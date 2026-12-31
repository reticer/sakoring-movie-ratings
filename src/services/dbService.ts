import { supabase } from '../api/supabaseClient';
import type {
  Person,
  Movie,
  WatchlistItem,
  WatchLog,
  ActivityLog,
  DatabaseExport,
} from '../types';
import { getLocalDateString } from '../utils/date';

const isMissingSchemaError = (message?: string): boolean => {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('does not exist') ||
    lower.includes('could not find') ||
    lower.includes('schema cache') ||
    lower.includes('relation')
  );
};

export const dbService = {
  // ---------------------------------------------------------------------------
  // Activity Logs (non-blocking helper)
  // ---------------------------------------------------------------------------
  logActivity: async (entry: {
    action: string;
    movie_title?: string;
    tmdb_id?: number;
    movie_id?: number;
    person_id?: number;
    event_date?: string;
    details?: Record<string, unknown>;
  }): Promise<void> => {
    try {
      const { error } = await supabase.from('activity_logs').insert([
        {
          ...entry,
          created_at: new Date().toISOString(),
        },
      ]);
      if (error && !isMissingSchemaError(error.message)) {
        console.warn('Failed to record activity log:', error.message);
      }
    } catch {
      // Never block primary user action on activity log failure
    }
  },

  getActivityLogs: async (limit = 100): Promise<{ data: ActivityLog[]; missingTable: boolean }> => {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      if (isMissingSchemaError(error.message)) {
        return { data: [], missingTable: true };
      }
      throw error;
    }
    return { data: (data || []) as ActivityLog[], missingTable: false };
  },

  // ---------------------------------------------------------------------------
  // People (with distinct colors)
  // ---------------------------------------------------------------------------
  getPeople: async (): Promise<Person[]> => {
    const { data, error } = await supabase.from('people').select('*').order('id');
    if (error) throw error;
    return (data || []) as Person[];
  },

  addPerson: async (name: string, color?: string): Promise<Person> => {
    const payload = color ? { name, color } : { name };
    const { data, error } = await supabase.from('people').insert([payload]).select();
    if (error) {
      if (color && isMissingSchemaError(error.message)) {
        const { data: fallback, error: fallbackErr } = await supabase
          .from('people')
          .insert([{ name }])
          .select();
        if (fallbackErr) throw fallbackErr;
        return fallback[0] as Person;
      }
      throw error;
    }
    const created = data[0] as Person;
    void dbService.logActivity({
      action: 'add_person',
      person_id: created.id,
      event_date: getLocalDateString(),
      details: { name, color },
    });
    return created;
  },

  updatePerson: async (id: number, name: string, color?: string): Promise<boolean> => {
    const payload = color ? { name, color } : { name };
    const { error } = await supabase.from('people').update(payload).eq('id', id);
    if (error) {
      if (color && isMissingSchemaError(error.message)) {
        const { error: fallbackErr } = await supabase.from('people').update({ name }).eq('id', id);
        if (fallbackErr) throw fallbackErr;
        return true;
      }
      throw error;
    }
    return true;
  },

  deletePerson: async (id: number): Promise<boolean> => {
    const { error } = await supabase.from('people').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  // ---------------------------------------------------------------------------
  // Movies
  // ---------------------------------------------------------------------------
  checkMovieExistsByTmdbId: async (tmdbId: number): Promise<boolean> => {
    const { data, error } = await supabase
      .from('movies')
      .select('id')
      .eq('tmdb_id', tmdbId)
      .maybeSingle();
    if (error) throw error;
    return !!data;
  },

  addMovieWithScores: async (
    movieData: Partial<Movie>,
    scoresData: { person_id: number; score: number; comment?: string }[],
    watchedDate?: string
  ): Promise<Movie> => {
    const effectiveDate = watchedDate || getLocalDateString();

    let insertedMovie: Movie | null = null;
    const { data: movie, error: movieError } = await supabase
      .from('movies')
      .insert([movieData])
      .select()
      .single();

    if (movieError) {
      // Fallback if release_date column hasn't been added via migration SQL yet
      if ('release_date' in movieData && isMissingSchemaError(movieError.message)) {
        const { release_date: _rd, ...withoutReleaseDate } = movieData;
        const { data: fallbackMovie, error: fallbackMovieErr } = await supabase
          .from('movies')
          .insert([withoutReleaseDate])
          .select()
          .single();
        if (fallbackMovieErr) throw fallbackMovieErr;
        insertedMovie = fallbackMovie as Movie;
      } else {
        throw movieError;
      }
    } else {
      insertedMovie = movie as Movie;
    }

    const createdAtIso = new Date().toISOString();
    const scoresToInsert = scoresData.map((s) => ({
      ...s,
      movie_id: insertedMovie.id,
      created_at: createdAtIso,
    }));
    const { error: scoresError } = await supabase.from('scores').insert(scoresToInsert);

    if (scoresError) {
      console.warn('Failed to bulk insert scores with comment/created_at, falling back...', scoresError.message);
      const fallbackScoresToInsert = scoresData.map(({ comment: _c, ...rest }) => ({
        ...rest,
        movie_id: insertedMovie.id,
        created_at: createdAtIso,
      }));
      const { error: fallbackError } = await supabase.from('scores').insert(fallbackScoresToInsert);

      if (fallbackError) {
        console.warn('Failed again, falling back to minimal payload without created_at...', fallbackError.message);
        const minimalScoresToInsert = scoresData.map(({ comment: _c, ...rest }) => ({
          ...rest,
          movie_id: insertedMovie.id,
        }));
        const { error: finalError } = await supabase.from('scores').insert(minimalScoresToInsert);
        if (finalError) {
          await supabase.from('movies').delete().eq('id', insertedMovie.id);
          throw finalError;
        }
      }
    }

    // Automatically log initial watch dates for every member who scored this movie
    try {
      const uniquePersonIds = Array.from(new Set(scoresData.map((s) => s.person_id)));
      const logsPayload = uniquePersonIds.map((person_id) => ({
        movie_id: insertedMovie.id,
        person_id,
        watched_date: effectiveDate,
        is_initial: true,
        created_at: createdAtIso,
      }));
      const { error: logErr } = await supabase
        .from('watch_logs')
        .upsert(logsPayload, { onConflict: 'movie_id,person_id,watched_date' });
      if (logErr && !isMissingSchemaError(logErr.message)) {
        console.warn('Failed to insert initial watch_logs:', logErr.message);
      }
    } catch {
      // Ignore if migration hasn't been executed yet
    }

    // Automatically remove from watchlist if this movie was in watchlist
    if (movieData.tmdb_id) {
      try {
        await dbService.removeFromWatchlistByTmdbId(movieData.tmdb_id);
      } catch {
        // Ignore if watchlist table hasn't been created yet
      }
    }

    void dbService.logActivity({
      action: 'add_movie',
      movie_title: insertedMovie.title,
      tmdb_id: insertedMovie.tmdb_id,
      movie_id: insertedMovie.id,
      event_date: effectiveDate,
      details: {
        average_score: insertedMovie.average_score,
        raters_count: scoresData.length,
      },
    });

    return insertedMovie;
  },

  getMoviesWithScores: async (): Promise<Movie[]> => {
    const { data: dataFull, error: errFull } = await supabase
      .from('movies')
      .select(`*, scores(id, person_id, score, comment, created_at, people(id, name, color))`)
      .order('created_at', { ascending: false });

    if (!errFull && dataFull) {
      return (dataFull as Array<Movie & { scores?: Movie['scoreList'] }>).map((m) => ({
        ...m,
        scoreList: m.scores || [],
      }));
    }

    const { data: dataWithComments, error: errComments } = await supabase
      .from('movies')
      .select(`*, scores(id, person_id, score, comment, people(name))`)
      .order('created_at', { ascending: false });

    if (errComments) {
      const { data: dataFallback, error: errFallback } = await supabase
        .from('movies')
        .select(`*, scores(id, score, people(name))`)
        .order('created_at', { ascending: false });
      if (errFallback) throw errFallback;
      return (dataFallback || []) as Movie[];
    }

    return ((dataWithComments || []) as Array<Movie & { scores?: Movie['scoreList'] }>).map((m) => ({
      ...m,
      scoreList: m.scores || [],
    }));
  },

  getMovieById: async (id: number): Promise<Movie> => {
    const { data: movie, error: movieError } = await supabase
      .from('movies')
      .select('*')
      .eq('id', id)
      .single();
    if (movieError) throw movieError;

    const { data: scoresFull, error: errFull } = await supabase
      .from('scores')
      .select(`id, score, person_id, comment, created_at, people(id, name, color)`)
      .eq('movie_id', id);

    if (!errFull) {
      return { ...movie, scoreList: scoresFull || [] } as Movie;
    }

    const { data: scoresWithComment, error: scoresErrorWithComment } = await supabase
      .from('scores')
      .select(`id, score, person_id, comment, people(name)`)
      .eq('movie_id', id);

    if (scoresErrorWithComment) {
      const { data: fallbackScores, error: fallbackError } = await supabase
        .from('scores')
        .select(`id, score, person_id, people(name)`)
        .eq('movie_id', id);
      if (fallbackError) throw fallbackError;
      return { ...movie, scoreList: fallbackScores || [] } as Movie;
    }

    return { ...movie, scoreList: scoresWithComment || [] } as Movie;
  },

  updateMovieDetails: async (id: number, updates: Partial<Movie>): Promise<boolean> => {
    const { error } = await supabase.from('movies').update(updates).eq('id', id);
    if (error) throw error;
    return true;
  },

  deleteMovie: async (id: number, movieTitle?: string): Promise<boolean> => {
    const { error } = await supabase.from('movies').delete().eq('id', id);
    if (error) throw error;
    void dbService.logActivity({
      action: 'delete_movie',
      movie_title: movieTitle,
      event_date: getLocalDateString(),
    });
    return true;
  },

  // ---------------------------------------------------------------------------
  // Scores (also records watch_logs automatically)
  // ---------------------------------------------------------------------------
  addScore: async (
    scoreData: { movie_id: number; person_id: number; score: number; comment?: string },
    watchedDate?: string,
    movieTitle?: string
  ): Promise<boolean> => {
    const createdAtIso = new Date().toISOString();
    const { error: insertError } = await supabase
      .from('scores')
      .insert([{ ...scoreData, created_at: createdAtIso }]);

    if (insertError) {
      console.warn('Failed to insert score with comment/created_at, falling back to basic insert:', insertError.message);
      const { comment: _c, ...basicScoreData } = scoreData;
      const { error: fallbackError } = await supabase
        .from('scores')
        .insert([{ ...basicScoreData, created_at: createdAtIso }]);

      if (fallbackError) {
        const { error: finalError } = await supabase.from('scores').insert([basicScoreData]);
        if (finalError) throw finalError;
      }
    }

    // Record watch log for this person & date
    const effectiveDate = watchedDate || getLocalDateString();
    try {
      const { data: existingLogs } = await supabase
        .from('watch_logs')
        .select('id')
        .eq('movie_id', scoreData.movie_id)
        .limit(1);
      const isInitial = !existingLogs || existingLogs.length === 0;
      await supabase
        .from('watch_logs')
        .upsert(
          [
            {
              movie_id: scoreData.movie_id,
              person_id: scoreData.person_id,
              watched_date: effectiveDate,
              is_initial: isInitial,
              created_at: createdAtIso,
            },
          ],
          { onConflict: 'movie_id,person_id,watched_date' }
        );
    } catch {
      // Ignore if migration hasn't run yet
    }

    void dbService.logActivity({
      action: 'add_score',
      movie_id: scoreData.movie_id,
      movie_title: movieTitle,
      person_id: scoreData.person_id,
      event_date: effectiveDate,
      details: { score: scoreData.score },
    });

    return true;
  },

  updateScore: async (id: number, score: number): Promise<boolean> => {
    const { error } = await supabase.from('scores').update({ score }).eq('id', id);
    if (error) throw error;
    return true;
  },

  deleteScore: async (id: number): Promise<boolean> => {
    const { error } = await supabase.from('scores').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  // ---------------------------------------------------------------------------
  // Watchlist (❤️ อยากดู)
  // ---------------------------------------------------------------------------
  getWatchlist: async (): Promise<{ data: WatchlistItem[]; missingTable: boolean }> => {
    const { data, error } = await supabase
      .from('watchlist')
      .select('*')
      .order('release_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingSchemaError(error.message)) {
        return { data: [], missingTable: true };
      }
      throw error;
    }
    return { data: (data || []) as WatchlistItem[], missingTable: false };
  },

  addToWatchlist: async (movie: {
    tmdb_id: number;
    title: string;
    original_title?: string;
    release_date?: string;
    release_year?: number;
    poster_url?: string;
    overview?: string;
  }): Promise<WatchlistItem> => {
    const payload = {
      tmdb_id: movie.tmdb_id,
      title: movie.title,
      original_title: movie.original_title || null,
      release_date: movie.release_date || null,
      release_year: movie.release_year || (movie.release_date ? parseInt(movie.release_date.substring(0, 4), 10) : null),
      poster_url: movie.poster_url || null,
      overview: movie.overview || null,
      created_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('watchlist')
      .upsert([payload], { onConflict: 'tmdb_id' })
      .select()
      .single();
    if (error) throw error;

    void dbService.logActivity({
      action: 'add_watchlist',
      movie_title: movie.title,
      tmdb_id: movie.tmdb_id,
      event_date: movie.release_date || getLocalDateString(),
    });
    return data as WatchlistItem;
  },

  removeFromWatchlist: async (id: number, movieTitle?: string): Promise<boolean> => {
    const { error } = await supabase.from('watchlist').delete().eq('id', id);
    if (error) throw error;
    void dbService.logActivity({
      action: 'remove_watchlist',
      movie_title: movieTitle,
      event_date: getLocalDateString(),
    });
    return true;
  },

  removeFromWatchlistByTmdbId: async (tmdbId: number): Promise<boolean> => {
    const { error } = await supabase.from('watchlist').delete().eq('tmdb_id', tmdbId);
    if (error) {
      if (isMissingSchemaError(error.message)) return false;
      throw error;
    }
    return true;
  },

  // ---------------------------------------------------------------------------
  // Watch Logs (วันที่ไปดูหนังรายคน → จุดสีบนปฏิทิน)
  // ---------------------------------------------------------------------------
  getWatchLogs: async (): Promise<{ data: WatchLog[]; missingTable: boolean }> => {
    const { data, error } = await supabase
      .from('watch_logs')
      .select(`*, movies(id, title, original_title, poster_url, average_score, release_year, tmdb_id), people(id, name, color)`)
      .order('watched_date', { ascending: false });

    if (error) {
      if (isMissingSchemaError(error.message)) {
        return { data: [], missingTable: true };
      }
      // Fallback if people.color column doesn't exist
      const { data: fallback, error: fbErr } = await supabase
        .from('watch_logs')
        .select(`*, movies(id, title, original_title, poster_url, average_score, release_year, tmdb_id), people(id, name)`)
        .order('watched_date', { ascending: false });
      if (fbErr) {
        if (isMissingSchemaError(fbErr.message)) {
          return { data: [], missingTable: true };
        }
        throw fbErr;
      }
      return { data: (fallback || []) as WatchLog[], missingTable: false };
    }

    return { data: (data || []) as WatchLog[], missingTable: false };
  },

  addWatchLogs: async (
    entries: { movie_id: number; person_id: number; watched_date: string; is_initial?: boolean }[],
    movieTitle?: string
  ): Promise<boolean> => {
    if (entries.length === 0) return true;
    const nowIso = new Date().toISOString();
    const payload = entries.map((e) => ({
      movie_id: e.movie_id,
      person_id: e.person_id,
      watched_date: e.watched_date,
      is_initial: e.is_initial ?? false,
      created_at: nowIso,
    }));

    const { error } = await supabase
      .from('watch_logs')
      .upsert(payload, { onConflict: 'movie_id,person_id,watched_date' });
    if (error) throw error;

    void dbService.logActivity({
      action: 'log_watch',
      movie_id: entries[0].movie_id,
      movie_title: movieTitle,
      event_date: entries[0].watched_date,
      details: { people_count: entries.length },
    });

    return true;
  },

  deleteWatchLog: async (id: number, movieTitle?: string, watchedDate?: string): Promise<boolean> => {
    const { error } = await supabase.from('watch_logs').delete().eq('id', id);
    if (error) throw error;
    void dbService.logActivity({
      action: 'delete_watch_log',
      movie_title: movieTitle,
      event_date: watchedDate,
    });
    return true;
  },

  // ---------------------------------------------------------------------------
  // Export / Import (supports v1.0 & v2.0 backups)
  // ---------------------------------------------------------------------------
  exportDatabase: async (): Promise<DatabaseExport> => {
    const { data: people, error: errP } = await supabase.from('people').select('*');
    if (errP) throw errP;

    const { data: movies, error: errM } = await supabase.from('movies').select('*');
    if (errM) throw errM;

    const { data: scores, error: errS } = await supabase.from('scores').select('*');
    if (errS) throw errS;

    const [watchlistRes, watchLogsRes, activityLogsRes] = await Promise.all([
      dbService.getWatchlist().catch(() => ({ data: [] as WatchlistItem[] })),
      supabase
        .from('watch_logs')
        .select('*')
        .then((r) => (r.error ? [] : (r.data as WatchLog[]))),
      dbService.getActivityLogs(500).catch(() => ({ data: [] as ActivityLog[] })),
    ]);

    return {
      app: 'Family Movie Ratings',
      export_date: new Date().toISOString(),
      version: '2.0',
      data: {
        people: (people || []) as Person[],
        movies: (movies || []) as Movie[],
        scores: scores || [],
        watchlist: watchlistRes.data || [],
        watch_logs: watchLogsRes || [],
        activity_logs: activityLogsRes.data || [],
      },
    };
  },

  importDatabase: async (parsedData: unknown): Promise<boolean> => {
    const parsed = parsedData as Partial<DatabaseExport> | null;
    if (!parsed || !parsed.data) {
      throw new Error('รูปแบบไฟล์ไม่ถูกต้อง: ไม่พบชุดข้อมูล');
    }
    const { people, movies, scores, watchlist, watch_logs, activity_logs } = parsed.data;
    if (!Array.isArray(people) || !Array.isArray(movies) || !Array.isArray(scores)) {
      throw new Error('รูปแบบไฟล์ไม่ถูกต้อง: โครงสร้างข้อมูลไม่ครบถ้วน');
    }

    if (people.length > 0) {
      const { error } = await supabase.from('people').upsert(people);
      if (error) throw new Error('ข้อผิดพลาด People: ' + error.message);
    }
    if (movies.length > 0) {
      const { error } = await supabase.from('movies').upsert(movies);
      if (error) throw new Error('ข้อผิดพลาด Movies: ' + error.message);
    }
    if (scores.length > 0) {
      const { error } = await supabase.from('scores').upsert(scores);
      if (error) throw new Error('ข้อผิดพลาด Scores: ' + error.message);
    }
    if (Array.isArray(watchlist) && watchlist.length > 0) {
      const { error } = await supabase.from('watchlist').upsert(watchlist);
      if (error && !isMissingSchemaError(error.message)) {
        throw new Error('ข้อผิดพลาด Watchlist: ' + error.message);
      }
    }
    if (Array.isArray(watch_logs) && watch_logs.length > 0) {
      const { error } = await supabase.from('watch_logs').upsert(watch_logs);
      if (error && !isMissingSchemaError(error.message)) {
        throw new Error('ข้อผิดพลาด Watch Logs: ' + error.message);
      }
    }
    if (Array.isArray(activity_logs) && activity_logs.length > 0) {
      const { error } = await supabase.from('activity_logs').upsert(activity_logs);
      if (error && !isMissingSchemaError(error.message)) {
        throw new Error('ข้อผิดพลาด Activity Logs: ' + error.message);
      }
    }
    return true;
  },
};
