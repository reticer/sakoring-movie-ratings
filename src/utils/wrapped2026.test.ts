import { describe, it, expect, beforeEach } from 'vitest';
import {
  NY2026_DISMISSED_KEY,
  isNewYear2026EventActive,
  cleanupExpiredNewYearEvent,
  isDismissedToday,
  dismissForToday,
  computeWrapped2026Stats,
} from './wrapped2026';
import type { Movie, Person, WatchLog } from '../types';

describe('wrapped2026 event lifecycle', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('activates only during the 7-day window (2026-12-31 to 2027-01-06)', () => {
    expect(isNewYear2026EventActive('2026-12-30')).toBe(false);
    expect(isNewYear2026EventActive('2026-12-31')).toBe(true);
    expect(isNewYear2026EventActive('2027-01-01')).toBe(true);
    expect(isNewYear2026EventActive('2027-01-06')).toBe(true);
    expect(isNewYear2026EventActive('2027-01-07')).toBe(false);
  });

  it('cleans up localStorage dismissal flag only after expiry', () => {
    dismissForToday('2027-01-03');
    cleanupExpiredNewYearEvent('2027-01-03');
    expect(localStorage.getItem(NY2026_DISMISSED_KEY)).toBe('2027-01-03');

    cleanupExpiredNewYearEvent('2027-01-07');
    expect(localStorage.getItem(NY2026_DISMISSED_KEY)).toBeNull();
  });

  it('tracks dismissForToday for the exact matching date only', () => {
    expect(isDismissedToday('2026-12-31')).toBe(false);
    dismissForToday('2026-12-31');
    expect(isDismissedToday('2026-12-31')).toBe(true);
    expect(isDismissedToday('2027-01-01')).toBe(false);
  });
});

describe('computeWrapped2026Stats', () => {
  const people: Person[] = [
    { id: 1, name: 'Palm', color: '#3b82f6' },
    { id: 2, name: 'Balloon', color: '#f59e0b' },
    { id: 3, name: 'Kra', color: '#10b981' },
  ];

  const baseMovies: Movie[] = [
    {
      id: 101,
      title: 'La La Land',
      release_year: 2016,
      created_at: '2026-10-01T10:00:00.000Z', // Added in 2026, but released in 2016
      average_score: 10,
      scoreList: [
        { id: 1, movie_id: 101, person_id: 1, score: 10, created_at: '2026-10-01T10:00:00.000Z' },
      ],
    },
    {
      id: 201,
      title: 'Dune: Part Three',
      release_year: 2026,
      created_at: '2026-12-18T10:00:00.000Z',
      poster_url: 'https://example.com/dune.jpg',
      scoreList: [
        { id: 2, movie_id: 201, person_id: 1, score: 9.5, comment: 'Masterpiece!', created_at: '2026-12-18T10:00:00.000Z' },
        { id: 3, movie_id: 201, person_id: 2, score: 9.0, created_at: '2026-12-18T10:00:00.000Z' },
      ],
    },
    {
      id: 202,
      title: 'Backrooms',
      release_year: 2026,
      created_at: '2026-08-01T10:00:00.000Z',
      scoreList: [
        { id: 4, movie_id: 202, person_id: 1, score: 7.0, created_at: '2026-08-01T10:00:00.000Z' },
        { id: 5, movie_id: 202, person_id: 2, score: 10.0, comment: 'So intense', created_at: '2026-08-01T10:00:00.000Z' },
        { id: 6, movie_id: 202, person_id: 3, score: 8.5, created_at: '2026-08-01T10:00:00.000Z' },
      ],
    },
    {
      id: 203,
      title: 'Summer Release',
      release_date: '2026-07-15', // No release_year, matched via release_date
      created_at: '2026-07-20T10:00:00.000Z',
      scoreList: [
        { id: 7, movie_id: 203, person_id: 1, score: 8.0, created_at: '2026-07-20T10:00:00.000Z' },
      ],
    },
    {
      id: 204,
      title: 'Unrated 2026 Film',
      release_year: 2026,
      created_at: '2026-09-01T10:00:00.000Z',
      average_score: 0,
      scoreList: [],
    },
  ];

  const watchLogs: WatchLog[] = [
    { id: 99, movie_id: 101, person_id: 1, watched_date: '2026-10-01', is_initial: true, created_at: '2026-10-01T10:00:00.000Z' },
    { id: 1, movie_id: 201, person_id: 1, watched_date: '2026-12-18', is_initial: true, created_at: '2026-12-18T10:00:00.000Z' },
    { id: 2, movie_id: 202, person_id: 2, watched_date: '2026-08-01', is_initial: true, created_at: '2026-08-01T10:00:00.000Z' },
  ];

  it('filters strictly by 2026 release year/date and excludes older movies added in 2026', () => {
    const stats = computeWrapped2026Stats(baseMovies, people, watchLogs);

    expect(stats.totalMovies).toBe(4); // 201, 202, 203, 204 (excludes La La Land 2016)
    expect(stats.totalRatings).toBe(6);
    expect(stats.totalComments).toBe(2);
    expect(stats.activeMembersCount).toBe(3);

    // Top movies should exclude unrated 204 and La La Land (2016)
    expect(stats.topMovies.map((m) => m.movie.title)).toEqual([
      'Dune: Part Three',
      'Backrooms',
      'Summer Release',
    ]);
    expect(stats.topMovies[0].averageScore).toBeCloseTo(9.25, 2);
    expect(stats.topMovies[0].topQuote?.text).toBe('Masterpiece!');

    // MVP member should be Palm (3 ratings across 2026 releases only)
    expect(stats.memberRankings[0].person.name).toBe('Palm');
    expect(stats.memberRankings[0].ratingsCount).toBe(3);
    expect(stats.memberRankings[0].favoriteMovie?.title).toBe('Dune: Part Three');
    expect(stats.memberRankings[0].badgeEn).toBe('2026 Movie MVP');

    // Balloon rated Backrooms 10.0
    const balloon = stats.memberRankings.find((m) => m.person.name === 'Balloon');
    expect(balloon?.favoriteMovie?.title).toBe('Backrooms');
    expect(balloon?.favoriteMovie?.score).toBe(10);
  });

  it('returns empty results instead of leaking pre-2026 movies when no 2026 releases exist', () => {
    const onlyOld: Movie[] = [baseMovies[0]];
    const stats = computeWrapped2026Stats(onlyOld, people, [watchLogs[0]]);
    expect(stats.totalMovies).toBe(0);
    expect(stats.totalRatings).toBe(0);
    expect(stats.topMovies).toEqual([]);
  });
});
