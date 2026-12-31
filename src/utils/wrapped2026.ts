import type { Movie, Person, WatchLog } from '../types';
import { getPersonColor } from './colors';
import { getLocalDateString } from './date';

export const NY2026_EVENT_START = '2026-12-31';
export const NY2026_EVENT_END = '2027-01-06'; // 7 days inclusive: Dec 31, 2026 – Jan 6, 2027
export const NY2026_DISMISSED_KEY = 'sakoring_ny2026_dismissed_date';
export const NY2026_OPEN_EVENT = 'sakoring:open-ny2026';

export function isNewYear2026EventActive(today: string = getLocalDateString()): boolean {
  return today >= NY2026_EVENT_START && today <= NY2026_EVENT_END;
}

export function cleanupExpiredNewYearEvent(today: string = getLocalDateString()): void {
  if (today > NY2026_EVENT_END && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(NY2026_DISMISSED_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }
}

export function isDismissedToday(today: string = getLocalDateString()): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(NY2026_DISMISSED_KEY) === today;
  } catch {
    return false;
  }
}

export function dismissForToday(today: string = getLocalDateString()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(NY2026_DISMISSED_KEY, today);
  } catch {
    // Ignore storage restrictions
  }
}

export interface WrappedMovieScoreItem {
  personId: number;
  name: string;
  color: string;
  score: number;
  comment?: string;
}

export interface WrappedMovieEntry {
  movie: Movie;
  averageScore: number;
  raterCount: number;
  topQuote?: {
    author: string;
    text: string;
    color: string;
  };
  scores: WrappedMovieScoreItem[];
}

export interface WrappedMemberEntry {
  person: Person;
  color: string;
  ratingsCount: number;
  watchLogsCount: number;
  commentsCount: number;
  averageGiven: number;
  favoriteMovie?: {
    id: number;
    title: string;
    score: number;
    poster_url?: string;
  };
  badgeTh: string;
  badgeEn: string;
}

export interface Wrapped2026Stats {
  year: number;
  totalMovies: number;
  totalRatings: number;
  totalComments: number;
  familyAverage: number;
  activeMembersCount: number;
  topMovies: WrappedMovieEntry[];
  memberRankings: WrappedMemberEntry[];
}

const TARGET_YEAR = 2026;
const TARGET_YEAR_PREFIX = '2026-';

function isReleasedIn2026(movie: Movie): boolean {
  if (movie.release_year !== undefined && movie.release_year !== null) {
    return Number(movie.release_year) === TARGET_YEAR;
  }
  return Boolean(movie.release_date?.startsWith(TARGET_YEAR_PREFIX));
}

export function computeWrapped2026Stats(
  movies: Movie[],
  people: Person[],
  watchLogs: WatchLog[]
): Wrapped2026Stats {
  const scopedMovies = movies.filter(isReleasedIn2026);
  const scopedMovieIds = new Set(scopedMovies.map((m) => m.id));
  const scopedLogs = watchLogs.filter((l) => scopedMovieIds.has(l.movie_id));

  const personMap = new Map<number, Person>();
  people.forEach((p) => personMap.set(p.id, p));

  // Build top movie entries
  const movieEntries: WrappedMovieEntry[] = scopedMovies.map((movie) => {
    const rawScores = movie.scoreList || [];
    const mappedScores: WrappedMovieScoreItem[] = rawScores.map((s, idx) => {
      const pid = s.person_id ?? s.people?.id ?? -(idx + 1);
      const knownPerson = personMap.get(pid);
      const name = knownPerson?.name || s.people?.name || 'Member';
      const color = getPersonColor(
        knownPerson || { id: pid, color: s.people?.color },
        idx
      );
      if (pid > 0 && !personMap.has(pid) && s.people?.name) {
        personMap.set(pid, { id: pid, name: s.people.name, color: s.people.color });
      }
      return {
        personId: pid,
        name,
        color,
        score: Number(s.score) || 0,
        comment: s.comment?.trim() || undefined,
      };
    });

    const sortedScores = [...mappedScores].sort((a, b) => b.score - a.score);
    const averageScore =
      mappedScores.length > 0
        ? mappedScores.reduce((sum, s) => sum + s.score, 0) / mappedScores.length
        : Number(movie.average_score) || 0;

    const raterCount =
      mappedScores.length > 0
        ? mappedScores.length
        : movie.scores?.[0]?.count ?? 0;

    const quoteSource = sortedScores.find((s) => Boolean(s.comment));
    const topQuote = quoteSource && quoteSource.comment
      ? {
          author: quoteSource.name,
          text: quoteSource.comment,
          color: quoteSource.color,
        }
      : undefined;

    return {
      movie,
      averageScore,
      raterCount,
      topQuote,
      scores: sortedScores,
    };
  });

  const sortedMovieEntries = [...movieEntries].sort((a, b) => {
    if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
    if (b.raterCount !== a.raterCount) return b.raterCount - a.raterCount;
    return (b.movie.created_at || '').localeCompare(a.movie.created_at || '');
  });

  const topMovies = sortedMovieEntries.filter((e) => e.averageScore > 0).slice(0, 5);

  // Totals
  let totalRatings = 0;
  let totalComments = 0;
  const ratingSums: number[] = [];

  for (const entry of movieEntries) {
    if (entry.scores.length > 0) {
      totalRatings += entry.scores.length;
      for (const s of entry.scores) {
        ratingSums.push(s.score);
        if (s.comment) totalComments += 1;
      }
    } else if (entry.averageScore > 0) {
      ratingSums.push(entry.averageScore);
    }
  }

  const familyAverage =
    ratingSums.length > 0
      ? ratingSums.reduce((sum, v) => sum + v, 0) / ratingSums.length
      : 0;

  // Build member stats
  interface Accumulator {
    person: Person;
    color: string;
    ratingsCount: number;
    watchLogsCount: number;
    commentsCount: number;
    scoreSum: number;
    favoriteMovie?: {
      id: number;
      title: string;
      score: number;
      movieAvg: number;
      poster_url?: string;
    };
  }

  const allPeople = Array.from(personMap.values());
  const accMap = new Map<number, Accumulator>();
  allPeople.forEach((p, idx) => {
    accMap.set(p.id, {
      person: p,
      color: getPersonColor(p, idx),
      ratingsCount: 0,
      watchLogsCount: 0,
      commentsCount: 0,
      scoreSum: 0,
    });
  });

  for (const entry of movieEntries) {
    for (const s of entry.scores) {
      if (s.personId <= 0) continue;
      let acc = accMap.get(s.personId);
      if (!acc) {
        const fallbackPerson: Person = { id: s.personId, name: s.name, color: s.color };
        acc = {
          person: fallbackPerson,
          color: s.color,
          ratingsCount: 0,
          watchLogsCount: 0,
          commentsCount: 0,
          scoreSum: 0,
        };
        accMap.set(s.personId, acc);
      }

      acc.ratingsCount += 1;
      acc.scoreSum += s.score;
      if (s.comment) acc.commentsCount += 1;

      const currentFav = acc.favoriteMovie;
      const shouldReplace =
        !currentFav ||
        s.score > currentFav.score ||
        (s.score === currentFav.score && entry.averageScore > currentFav.movieAvg);

      if (shouldReplace) {
        acc.favoriteMovie = {
          id: entry.movie.id,
          title: entry.movie.title,
          score: s.score,
          movieAvg: entry.averageScore,
          poster_url: entry.movie.poster_url,
        };
      }
    }
  }

  for (const log of scopedLogs) {
    const acc = accMap.get(log.person_id);
    if (acc) {
      acc.watchLogsCount += 1;
    }
  }

  const sortedAccumulators = Array.from(accMap.values()).sort((a, b) => {
    if (b.ratingsCount !== a.ratingsCount) return b.ratingsCount - a.ratingsCount;
    if (b.watchLogsCount !== a.watchLogsCount) return b.watchLogsCount - a.watchLogsCount;
    if (b.commentsCount !== a.commentsCount) return b.commentsCount - a.commentsCount;
    return a.person.id - b.person.id;
  });

  // Assign distinct meaningful badges
  const assignedBadgeIds = new Set<number>();
  const badgeMap = new Map<number, { th: string; en: string }>();

  // #1 MVP
  if (sortedAccumulators[0] && sortedAccumulators[0].ratingsCount > 0) {
    const mvpId = sortedAccumulators[0].person.id;
    badgeMap.set(mvpId, { th: 'คอหนังตัวจริงแห่งปี', en: '2026 Movie MVP' });
    assignedBadgeIds.add(mvpId);
  }

  // Non-#1 candidates with >= 2 ratings for Generous / Tough Critic
  const qualifiedOthers = sortedAccumulators.filter(
    (a) => !assignedBadgeIds.has(a.person.id) && a.ratingsCount >= 2
  );

  if (qualifiedOthers.length > 0) {
    const generous = [...qualifiedOthers].sort(
      (a, b) => b.scoreSum / b.ratingsCount - a.scoreSum / a.ratingsCount
    )[0];
    badgeMap.set(generous.person.id, { th: 'สายให้คะแนนใจดี', en: 'Generous Rater' });
    assignedBadgeIds.add(generous.person.id);
  }

  const criticCandidates = qualifiedOthers.filter((a) => !assignedBadgeIds.has(a.person.id));
  if (criticCandidates.length > 0) {
    const critic = [...criticCandidates].sort(
      (a, b) => a.scoreSum / a.ratingsCount - b.scoreSum / b.ratingsCount
    )[0];
    badgeMap.set(critic.person.id, { th: 'นักวิจารณ์ตัวจริง', en: 'Tough Critic' });
    assignedBadgeIds.add(critic.person.id);
  }

  const reviewerCandidates = sortedAccumulators.filter(
    (a) => !assignedBadgeIds.has(a.person.id) && a.commentsCount > 0
  );
  if (reviewerCandidates.length > 0) {
    const reviewer = [...reviewerCandidates].sort((a, b) => b.commentsCount - a.commentsCount)[0];
    badgeMap.set(reviewer.person.id, { th: 'นักรีวิวประจำบ้าน', en: 'House Reviewer' });
    assignedBadgeIds.add(reviewer.person.id);
  }

  const memberRankings: WrappedMemberEntry[] = sortedAccumulators.map((acc) => {
    const badge = badgeMap.get(acc.person.id) || {
      th: 'คนรักหนัง 2026',
      en: '2026 Film Fan',
    };
    return {
      person: acc.person,
      color: acc.color,
      ratingsCount: acc.ratingsCount,
      watchLogsCount: acc.watchLogsCount,
      commentsCount: acc.commentsCount,
      averageGiven: acc.ratingsCount > 0 ? acc.scoreSum / acc.ratingsCount : 0,
      favoriteMovie: acc.favoriteMovie
        ? {
            id: acc.favoriteMovie.id,
            title: acc.favoriteMovie.title,
            score: acc.favoriteMovie.score,
            poster_url: acc.favoriteMovie.poster_url,
          }
        : undefined,
      badgeTh: badge.th,
      badgeEn: badge.en,
    };
  });

  const activeMembersCount = memberRankings.filter(
    (m) => m.ratingsCount > 0 || m.watchLogsCount > 0
  ).length;

  return {
    year: TARGET_YEAR,
    totalMovies: scopedMovies.length,
    totalRatings,
    totalComments,
    familyAverage,
    activeMembersCount,
    topMovies,
    memberRankings,
  };
}
