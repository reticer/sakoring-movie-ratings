export interface Person {
  id: number;
  name: string;
  color?: string;
  created_at?: string;
}

export interface Score {
  id: number;
  movie_id: number;
  person_id: number;
  score: number;
  comment?: string;
  created_at?: string;
  people?: { id?: number; name: string; color?: string };
  count?: number; // Sometimes returned as count from Supabase
}

export interface Movie {
  id: number;
  tmdb_id?: number;
  title: string;
  original_title?: string;
  release_year?: number;
  release_date?: string;
  poster_url?: string;
  overview?: string;
  average_score?: number;
  created_at: string;
  scores?: { count: number }[];
  scoreList?: Score[];
}

export interface WatchlistItem {
  id: number;
  tmdb_id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  release_year?: number;
  poster_url?: string;
  overview?: string;
  created_at: string;
}

export interface WatchLog {
  id: number;
  movie_id: number;
  person_id: number;
  watched_date: string; // YYYY-MM-DD
  is_initial: boolean;
  created_at: string;
  movies?: Partial<Movie>;
  people?: { id?: number; name: string; color?: string };
}

export interface ActivityLog {
  id: number;
  action: string;
  movie_title?: string;
  tmdb_id?: number;
  movie_id?: number;
  person_id?: number;
  event_date?: string;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface TmdbMovie {
  id: number;
  title: string;
  original_title: string;
  release_date?: string;
  poster_path: string | null;
  overview?: string;
  popularity?: number;
  vote_average?: number;
}

export interface DatabaseExport {
  app: string;
  export_date: string;
  version: string;
  data: {
    people: Person[];
    movies: Movie[];
    scores: Score[];
    watchlist?: WatchlistItem[];
    watch_logs?: WatchLog[];
    activity_logs?: ActivityLog[];
  };
}
