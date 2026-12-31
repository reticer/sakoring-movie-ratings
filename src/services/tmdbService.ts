import type { TmdbMovie } from '../types';
import { addMonths, getMonthBounds } from '../utils/date';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const MAX_MOVIES_PER_MONTH = 40;

const memoryCache = new Map<string, TmdbMovie[]>();
const inFlightRequests = new Map<string, Promise<TmdbMovie[]>>();

export function getTmdbApiKey(): string | null {
  const key = import.meta.env.VITE_TMDB_API_KEY || localStorage.getItem('TMDB_API_KEY');
  if (!key || key === 'YOUR_TMDB_API_KEY') return null;
  return key;
}

export function getPosterUrl(posterPath: string | null | undefined, size: 'w185' | 'w342' | 'w500' | 'original' = 'w500'): string | undefined {
  if (!posterPath) return undefined;
  return `https://image.tmdb.org/t/p/${size}${posterPath}`;
}

function readSessionCache(key: string): TmdbMovie[] | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) || null;
  }
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: TmdbMovie[] };
    // Cache for 6 hours
    if (Date.now() - parsed.savedAt < 6 * 60 * 60 * 1000 && Array.isArray(parsed.data)) {
      memoryCache.set(key, parsed.data);
      return parsed.data;
    }
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeSessionCache(key: string, data: TmdbMovie[]): void {
  memoryCache.set(key, data);
  try {
    sessionStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Ignore quota errors
  }
}

export const tmdbService = {
  searchMovies: async (query: string, lang: 'th' | 'en' = 'th'): Promise<TmdbMovie[]> => {
    const apiKey = getTmdbApiKey();
    if (!apiKey) {
      throw new Error('TMDB API key not configured');
    }
    const language = lang === 'th' ? 'th-TH' : 'en-US';
    const url = `${TMDB_BASE}/search/movie?api_key=${apiKey}&query=${encodeURIComponent(query)}&language=${language}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`TMDB search failed (${res.status})`);
    }
    const data = await res.json();
    const results: TmdbMovie[] = Array.isArray(data.results) ? data.results : [];

    // Fallback to English search if Thai search returns empty
    if (results.length === 0 && lang === 'th') {
      const enUrl = `${TMDB_BASE}/search/movie?api_key=${apiKey}&query=${encodeURIComponent(query)}&language=en-US`;
      const enRes = await fetch(enUrl);
      if (enRes.ok) {
        const enData = await enRes.json();
        return Array.isArray(enData.results) ? enData.results : [];
      }
    }

    return results;
  },

  /**
   * Fetches upcoming theatrical movies releasing in Thailand for a given month.
   * Strict past-date rule: returns [] immediately if the entire month is before todayStr.
   */
  getUpcomingMoviesByMonth: async (
    year: number,
    monthIndex: number,
    todayStr: string
  ): Promise<TmdbMovie[]> => {
    const { start, end } = getMonthBounds(year, monthIndex);

    // Past month → never fetch or show upcoming movies
    if (end < todayStr) {
      return [];
    }

    const effectiveStart = start < todayStr ? todayStr : start;
    const cacheKey = `tmdb_th_v2_${year}_${monthIndex}_${effectiveStart}`;

    const cached = readSessionCache(cacheKey);
    if (cached) {
      return cached;
    }

    const existingPromise = inFlightRequests.get(cacheKey);
    if (existingPromise) {
      return existingPromise;
    }

    const apiKey = getTmdbApiKey();
    if (!apiKey) {
      return [];
    }

    const floorMonth = addMonths(year, monthIndex, -6);
    const primaryFloor = getMonthBounds(floorMonth.year, floorMonth.monthIndex).start;

    const fetchPage = async (page: number): Promise<{ results: TmdbMovie[]; totalPages: number }> => {
      const url =
        `${TMDB_BASE}/discover/movie` +
        `?api_key=${apiKey}` +
        `&region=TH` +
        `&with_release_type=2|3` +
        `&release_date.gte=${effectiveStart}` +
        `&release_date.lte=${end}` +
        `&primary_release_date.gte=${primaryFloor}` +
        `&sort_by=popularity.desc` +
        `&language=th-TH` +
        `&page=${page}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`TMDB discover failed (${res.status})`);
      }
      const data = await res.json();
      return {
        results: Array.isArray(data.results) ? data.results : [],
        totalPages: typeof data.total_pages === 'number' ? data.total_pages : 1,
      };
    };

    const requestPromise = (async () => {
      try {
        const firstPage = await fetchPage(1);
        let combined: TmdbMovie[] = [...firstPage.results];

        if (firstPage.totalPages > 1) {
          const secondPage = await fetchPage(2);
          combined = combined.concat(secondPage.results);
        }

        // Deduplicate by id, keep only movies with poster and date within [todayStr, end]
        const seen = new Set<number>();
        const filtered: TmdbMovie[] = [];

        for (const movie of combined) {
          if (!movie || seen.has(movie.id)) continue;
          if (!movie.poster_path) continue;
          if (!movie.release_date) continue;
          if (movie.release_date < todayStr || movie.release_date > end) continue;
          seen.add(movie.id);
          filtered.push(movie);
          if (filtered.length >= MAX_MOVIES_PER_MONTH) break;
        }

        writeSessionCache(cacheKey, filtered);
        return filtered;
      } catch (err) {
        console.warn('Failed to fetch upcoming TH movies for month', year, monthIndex, err);
        return [];
      } finally {
        inFlightRequests.delete(cacheKey);
      }
    })();

    inFlightRequests.set(cacheKey, requestPromise);
    return requestPromise;
  },
};
