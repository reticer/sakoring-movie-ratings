import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { WatchlistItem } from '../types';
import {
  buildWatchlistReminderContent,
  getMoviesReleasingTomorrow,
  getNotificationPreferences,
  saveNotificationPreferences,
} from './notificationService';

const makeItem = (id: number, title: string, release_date?: string): WatchlistItem => ({
  id,
  tmdb_id: id * 100,
  title,
  release_date,
  poster_url: `https://image.tmdb.org/t/p/w500/poster-${id}.jpg`,
  created_at: '2026-12-30T00:00:00Z',
});

describe('notificationService helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('filters only watchlist movies releasing strictly tomorrow (daysUntil === 1)', () => {
    const items: WatchlistItem[] = [
      makeItem(1, 'Past Movie', '2026-12-30'),
      makeItem(2, 'Today Movie', '2026-12-31'),
      makeItem(3, 'Tomorrow Movie', '2027-01-01'),
      makeItem(4, 'Later Movie', '2027-01-02'),
      makeItem(5, 'No Date Movie', undefined),
    ];

    const result = getMoviesReleasingTomorrow(items, '2026-12-31');
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Tomorrow Movie');
  });

  it('formats concise, scannable content for single movie (TH & EN)', () => {
    const single = [makeItem(1, 'The Beekeeper 2', '2027-01-14')];

    const th = buildWatchlistReminderContent(single, 'th');
    expect(th?.title).toBe('พรุ่งนี้เข้าฉาย · The Beekeeper 2');
    expect(th?.body).toContain('14 ม.ค. 2570');
    expect(th?.url).toBe('/watchlist');

    const en = buildWatchlistReminderContent(single, 'en');
    expect(en?.title).toBe('Out Tomorrow · The Beekeeper 2');
    expect(en?.body).toContain('Jan 14, 2027');
  });

  it('formats concise, scannable content for multiple movies (TH & EN)', () => {
    const many = [
      makeItem(1, 'Movie A', '2027-01-14'),
      makeItem(2, 'Movie B', '2027-01-14'),
      makeItem(3, 'Movie C', '2027-01-14'),
      makeItem(4, 'Movie D', '2027-01-14'),
    ];

    const th = buildWatchlistReminderContent(many, 'th');
    expect(th?.title).toBe('พรุ่งนี้เข้าฉาย 4 เรื่อง');
    expect(th?.body).toBe('Movie A, Movie B, Movie C +1');

    const en = buildWatchlistReminderContent(many, 'en');
    expect(en?.title).toBe('4 Movies Out Tomorrow');
    expect(en?.body).toBe('Movie A, Movie B, Movie C +1');
  });

  it('returns null when no movies are passed', () => {
    expect(buildWatchlistReminderContent([], 'th')).toBeNull();
  });

  it('persists master and sub-toggle preferences in localStorage', () => {
    expect(getNotificationPreferences()).toEqual({ enabled: false, watchlistOneDay: true });

    saveNotificationPreferences({ enabled: true, watchlistOneDay: false });
    expect(getNotificationPreferences()).toEqual({ enabled: true, watchlistOneDay: false });

    saveNotificationPreferences({ enabled: false, watchlistOneDay: false });
    expect(getNotificationPreferences()).toEqual({ enabled: false, watchlistOneDay: false });
  });
});
