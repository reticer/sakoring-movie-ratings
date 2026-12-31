import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { tmdbService } from './tmdbService';

describe('tmdbService.getUpcomingMoviesByMonth', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.setItem('TMDB_API_KEY', 'test-api-key');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('returns empty array without fetching for past months', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await tmdbService.getUpcomingMoviesByMonth(2026, 10, '2026-12-31'); // Nov 2026
    expect(result).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('filters TH theatrical new releases with primary_release_date floor and deduplicates concurrent requests', async () => {
    const sampleMovie = {
      id: 1440769,
      title: 'นรกเรียกพ่อ 2',
      original_title: 'The Beekeeper 2',
      release_date: '2027-01-14',
      poster_path: '/2bnbsFOayx4mjDPlCjgcqE2mDVP.jpg',
      overview: 'Action sequel',
      popularity: 23.8,
      vote_average: 0,
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        total_pages: 1,
        results: [sampleMovie],
      }),
    } as Response);

    // Call twice concurrently (like React 19 StrictMode double-mount)
    const [res1, res2] = await Promise.all([
      tmdbService.getUpcomingMoviesByMonth(2027, 0, '2026-12-31'), // Jan 2027
      tmdbService.getUpcomingMoviesByMonth(2027, 0, '2026-12-31'),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('region=TH');
    expect(calledUrl).toContain('with_release_type=2|3');
    expect(calledUrl).toContain('primary_release_date.gte=2026-07-01');
    expect(calledUrl).toContain('release_date.gte=2027-01-01');
    expect(calledUrl).toContain('release_date.lte=2027-01-31');

    expect(res1).toHaveLength(1);
    expect(res1[0].original_title).toBe('The Beekeeper 2');
    expect(res2).toEqual(res1);
  });
});
