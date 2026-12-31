import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import {
  Heart,
  Star,
  Plus,
  Loader2,
  X,
  ImageOff,
  AlertCircle,
  ChevronRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../contexts/AppContext';
import { useLanguage } from '../contexts/LanguageContext';
import { tmdbService, getPosterUrl } from '../services/tmdbService';
import { dbService } from '../services/dbService';
import type { TmdbMovie, WatchLog, Movie } from '../types';
import {
  getLocalDateString,
  getMonthKey,
  getMonthBounds,
  addMonths,
  formatDisplayDate,
  formatMonthTitle,
} from '../utils/date';
import { getPersonColor } from '../utils/colors';
import { Modal } from '../components/ui/Modal';
import { LogWatchModal } from '../components/calendar/LogWatchModal';

interface MonthSpec {
  year: number;
  monthIndex: number;
}

const WEEKDAYS_TH = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const WEEKDAYS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const Calendar: React.FC = () => {
  const { t, language } = useLanguage();
  const {
    movies,
    people,
    watchlist,
    watchLogs,
    needsMigration,
    refreshWatchlist,
    refreshWatchLogs,
    navigate,
  } = useApp();

  const todayStr = useMemo(() => getLocalDateString(), []);
  const nowDate = useMemo(() => new Date(), []);
  const currentYear = nowDate.getFullYear();
  const currentMonthIndex = nowDate.getMonth();

  // Continuous vertical scroll: past 2 months + current month + 6 months ahead
  const [months, setMonths] = useState<MonthSpec[]>(() => {
    const list: MonthSpec[] = [];
    for (let offset = -2; offset <= 6; offset++) {
      list.push(addMonths(currentYear, currentMonthIndex, offset));
    }
    return list;
  });

  const [upcomingByMonth, setUpcomingByMonth] = useState<Record<string, TmdbMovie[]>>({});
  const [loadingFuture, setLoadingFuture] = useState(false);
  const fetchedMonthsRef = useRef<Set<string>>(new Set());

  const [selectedMemberId, setSelectedMemberId] = useState<'all' | number>('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [togglingTmdbId, setTogglingTmdbId] = useState<number | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<number | null>(null);

  const currentMonthRef = useRef<HTMLElement | null>(null);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const hasScrolledToCurrentRef = useRef(false);
  const [readyForTopLoad, setReadyForTopLoad] = useState(false);
  const pendingScrollHeightRef = useRef<number | null>(null);
  const isPrependingRef = useRef(false);

  useEffect(() => {
    let timerId: number | undefined;
    if (!hasScrolledToCurrentRef.current && currentMonthRef.current) {
      hasScrolledToCurrentRef.current = true;
      requestAnimationFrame(() => {
        currentMonthRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
        timerId = window.setTimeout(() => {
          setReadyForTopLoad(true);
        }, 150);
      });
    }
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    const toFetch = months.filter(({ year, monthIndex }) => {
      const key = getMonthKey(year, monthIndex);
      if (fetchedMonthsRef.current.has(key)) return false;
      const { end } = getMonthBounds(year, monthIndex);
      if (end < todayStr) {
        fetchedMonthsRef.current.add(key);
        return false;
      }
      return true;
    });

    if (toFetch.length === 0) return;

    let cancelled = false;
    setLoadingFuture(true);

    Promise.all(
      toFetch.map(async (m) => {
        const key = getMonthKey(m.year, m.monthIndex);
        const list = await tmdbService.getUpcomingMoviesByMonth(m.year, m.monthIndex, todayStr);
        return { key, list };
      })
    )
      .then((results) => {
        if (cancelled) return;
        for (const { key } of results) {
          fetchedMonthsRef.current.add(key);
        }
        setUpcomingByMonth((prev) => {
          const next = { ...prev };
          for (const { key, list } of results) {
            next[key] = list;
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingFuture(false);
      });

    return () => {
      cancelled = true;
    };
  }, [months, todayStr]);

  // Auto-load past months when scrolling near the top with zero-jump scroll anchoring
  useEffect(() => {
    const node = topSentinelRef.current;
    if (!node || !readyForTopLoad) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isPrependingRef.current) {
          isPrependingRef.current = true;
          pendingScrollHeightRef.current = document.documentElement.scrollHeight;
          setMonths((prev) => {
            const first = prev[0];
            const prepends = [-3, -2, -1].map((i) => addMonths(first.year, first.monthIndex, i));
            return [...prepends, ...prev];
          });
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [readyForTopLoad, months.length]);

  useLayoutEffect(() => {
    if (pendingScrollHeightRef.current === null) return;
    const delta = document.documentElement.scrollHeight - pendingScrollHeightRef.current;
    pendingScrollHeightRef.current = null;
    if (delta > 0) {
      window.scrollBy(0, delta);
    }
    const timerId = window.setTimeout(() => {
      isPrependingRef.current = false;
    }, 150);
    return () => window.clearTimeout(timerId);
  }, [months]);

  useEffect(() => {
    const node = bottomSentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setMonths((prev) => {
            const last = prev[prev.length - 1];
            const additions = [1, 2, 3].map((i) => addMonths(last.year, last.monthIndex, i));
            return [...prev, ...additions];
          });
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [months.length]);

  const scrollToToday = () => {
    currentMonthRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const movieById = useMemo(() => {
    const map = new Map<number, Movie>();
    for (const m of movies) map.set(m.id, m);
    return map;
  }, [movies]);

  const personById = useMemo(() => {
    const map = new Map<number, { id: number; name: string; color: string }>();
    people.forEach((p, idx) => {
      map.set(p.id, { id: p.id, name: p.name, color: getPersonColor(p, idx) });
    });
    return map;
  }, [people]);

  const watchlistByTmdbId = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of watchlist) map.set(item.tmdb_id, item.id);
    return map;
  }, [watchlist]);

  // Upcoming TH releases strictly >= todayStr
  const upcomingByDate = useMemo(() => {
    const map = new Map<string, TmdbMovie[]>();
    for (const list of Object.values(upcomingByMonth)) {
      for (const movie of list) {
        if (!movie.release_date || movie.release_date < todayStr) continue;
        const arr = map.get(movie.release_date) || [];
        arr.push(movie);
        map.set(movie.release_date, arr);
      }
    }
    for (const [, arr] of map) {
      arr.sort((a, b) => {
        const aWish = watchlistByTmdbId.has(a.id) ? 1 : 0;
        const bWish = watchlistByTmdbId.has(b.id) ? 1 : 0;
        if (aWish !== bWish) return bWish - aWish;
        return (b.popularity || 0) - (a.popularity || 0);
      });
    }
    return map;
  }, [upcomingByMonth, todayStr, watchlistByTmdbId]);

  const logsByDate = useMemo(() => {
    const map = new Map<string, WatchLog[]>();
    for (const log of watchLogs) {
      if (selectedMemberId !== 'all' && log.person_id !== selectedMemberId) continue;
      const arr = map.get(log.watched_date) || [];
      arr.push(log);
      map.set(log.watched_date, arr);
    }
    return map;
  }, [watchLogs, selectedMemberId]);

  const handleToggleWatchlist = useCallback(
    async (movie: TmdbMovie) => {
      setTogglingTmdbId(movie.id);
      try {
        const existingId = watchlistByTmdbId.get(movie.id);
        if (existingId) {
          await dbService.removeFromWatchlist(existingId, movie.title || movie.original_title);
          toast.success(t('watchlist.removed_toast'));
        } else {
          await dbService.addToWatchlist({
            tmdb_id: movie.id,
            title: movie.title || movie.original_title,
            original_title: movie.original_title,
            release_date: movie.release_date,
            poster_url: getPosterUrl(movie.poster_path, 'w500'),
            overview: movie.overview,
          });
          toast.success(t('watchlist.added_toast'));
        }
        await refreshWatchlist();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : t('error.generic');
        toast.error(msg);
      } finally {
        setTogglingTmdbId(null);
      }
    },
    [watchlistByTmdbId, refreshWatchlist, t]
  );

  const handleDeleteWatchLog = async (log: WatchLog) => {
    setDeletingLogId(log.id);
    try {
      const m = movieById.get(log.movie_id) || log.movies;
      await dbService.deleteWatchLog(log.id, m?.title, log.watched_date);
      await refreshWatchLogs();
      toast.success(t('calendar.log_deleted_toast'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('error.generic');
      toast.error(msg);
    } finally {
      setDeletingLogId(null);
    }
  };

  const selectedDayUpcoming = useMemo(() => {
    if (!selectedDate || selectedDate < todayStr) return [];
    return upcomingByDate.get(selectedDate) || [];
  }, [selectedDate, todayStr, upcomingByDate]);

  const selectedDayLogsGrouped = useMemo(() => {
    if (!selectedDate) return [];
    const logs = logsByDate.get(selectedDate) || [];
    const map = new Map<number, { movie: Partial<Movie>; logs: WatchLog[] }>();
    for (const log of logs) {
      const existing = map.get(log.movie_id);
      if (existing) {
        existing.logs.push(log);
      } else {
        const movieData = movieById.get(log.movie_id) || log.movies || { id: log.movie_id, title: 'Unknown' };
        map.set(log.movie_id, { movie: movieData, logs: [log] });
      }
    }
    return Array.from(map.values());
  }, [selectedDate, logsByDate, movieById]);

  const weekdays = language === 'th' ? WEEKDAYS_TH : WEEKDAYS_EN;
  const currentMonthKey = getMonthKey(currentYear, currentMonthIndex);

  return (
    <div className="max-w-7xl mx-auto w-full pb-36">
      {/* Locked Sticky Header (unified padding & alignment with Movies & Watchlist) */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur-xl border-b border-white/[0.06]">
        <div className="px-4 md:px-8 pt-4 md:pt-8 pb-2">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-3xl md:text-5xl font-black text-slate-50 tracking-tight leading-tight">
              {t('calendar.title')}
            </h1>
            <button
              type="button"
              onClick={scrollToToday}
              className="mt-0.5 px-4 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold transition-colors active:scale-95 shrink-0"
            >
              {t('common.today')}
            </button>
          </div>

          {/* Flat Member Filter Row (No Borders) */}
          {people.length > 0 && (
            <div className="mt-4 md:mt-5 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedMemberId('all')}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                  selectedMemberId === 'all'
                    ? 'bg-white/12 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t('calendar.all_members')}
              </button>
              {people.map((person, index) => {
                const color = getPersonColor(person, index);
                const active = selectedMemberId === person.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setSelectedMemberId(active ? 'all' : person.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                      active
                        ? 'bg-white/12 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    {person.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Weekday Row */}
        <div className="px-2 sm:px-4 md:px-8">
          <div className="grid grid-cols-7 text-center py-2">
            {weekdays.map((day, idx) => (
              <div
                key={`${day}-${idx}`}
                className={`text-[11px] sm:text-xs font-semibold tracking-wide ${
                  idx === 0 || idx === 6 ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {day}
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* Borderless Continuous Month Scroll */}
      <div className="px-2 sm:px-4 md:px-8 pt-4 space-y-10">
        {needsMigration && (
          <div className="mx-2 sm:mx-0 py-3 px-4 rounded-xl bg-amber-500/10 text-amber-300 text-xs flex items-start gap-2.5">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <p>{t('calendar.migration_notice')}</p>
          </div>
        )}

        {/* Automatic Top Infinite Scroll Sentinel */}
        <div ref={topSentinelRef} className="h-4" />

        {months.map(({ year, monthIndex }) => {
          const monthKey = getMonthKey(year, monthIndex);
          const isCurrentMonth = monthKey === currentMonthKey;
          const { daysInMonth, firstWeekday } = getMonthBounds(year, monthIndex);

          // Chunk days into week rows so each week has a single hairline top divider (true iOS Calendar)
          const cells: (number | null)[] = [
            ...Array.from({ length: firstWeekday }, () => null),
            ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
          ];
          while (cells.length % 7 !== 0) {
            cells.push(null);
          }
          const weeks: (number | null)[][] = [];
          for (let i = 0; i < cells.length; i += 7) {
            weeks.push(cells.slice(i, i + 7));
          }

          return (
            <section
              key={monthKey}
              ref={isCurrentMonth ? currentMonthRef : undefined}
              className="scroll-mt-44 sm:scroll-mt-48"
            >
              {/* Clean Month Title */}
              <h2
                className={`px-2 sm:px-1 mb-2.5 text-xl sm:text-2xl font-bold tracking-tight ${
                  isCurrentMonth ? 'text-red-500' : 'text-white'
                }`}
              >
                {formatMonthTitle(year, monthIndex, language)}
              </h2>

              {/* Week Rows separated only by hairlines */}
              <div>
                {weeks.map((week, weekIdx) => (
                  <div
                    key={`${monthKey}-w${weekIdx}`}
                    className="grid grid-cols-7 gap-1 sm:gap-2 py-1.5 border-t border-white/[0.06]"
                  >
                    {week.map((dayNum, weekday) => {
                      if (dayNum === null) {
                        return <div key={`empty-${monthKey}-${weekIdx}-${weekday}`} className="h-[92px] sm:h-[138px]" />;
                      }

                      const dateStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                      const isToday = dateStr === todayStr;
                      const isPast = dateStr < todayStr;
                      const isRightEdge = weekday >= 4;

                      // Tier 1: Upcoming TH releases (NEVER on past dates)
                      const upcoming = isPast ? [] : upcomingByDate.get(dateStr) || [];
                      const hasUpcoming = upcoming.length > 0;
                      const primaryUpcoming = upcoming[0];
                      const hasWishlistedUpcoming = upcoming.some((m) => watchlistByTmdbId.has(m.id));

                      // Tier 2: Initial Library Watch Date (past & today)
                      const dayLogs = logsByDate.get(dateStr) || [];
                      const initialLogs = dayLogs.filter((l) => l.is_initial);
                      const hasInitialWatch = initialLogs.length > 0;
                      const primaryInitialMovie = hasInitialWatch
                        ? movieById.get(initialLogs[0].movie_id) || initialLogs[0].movies
                        : undefined;

                      // Tier 3: Unique member colored dots
                      const memberColors: { personId: number; name: string; color: string }[] = [];
                      const seenMembers = new Set<number>();
                      for (const log of dayLogs) {
                        if (seenMembers.has(log.person_id)) continue;
                        seenMembers.add(log.person_id);
                        const info = personById.get(log.person_id);
                        memberColors.push({
                          personId: log.person_id,
                          name: info?.name || log.people?.name || '',
                          color:
                            info?.color ||
                            getPersonColor(log.people ? { id: log.person_id, color: log.people.color } : undefined),
                        });
                      }

                      const upcomingPoster = primaryUpcoming
                        ? getPosterUrl(primaryUpcoming.poster_path, 'w185')
                        : undefined;
                      const initialPoster = primaryInitialMovie?.poster_url;
                      const isTier1 = hasUpcoming && Boolean(upcomingPoster);
                      const isTier2 = !isTier1 && hasInitialWatch && Boolean(initialPoster);

                      return (
                        <div key={dateStr} className="relative group">
                          {isTier1 ? (
                            /* Tier 1: Clean full-bleed poster (no date number overlay) */
                            <button
                              type="button"
                              onClick={() => setSelectedDate(dateStr)}
                              aria-label={`${formatDisplayDate(dateStr, language)} - ${primaryUpcoming.title}`}
                              className={`relative w-full h-[92px] sm:h-[138px] rounded-xl sm:rounded-2xl overflow-hidden bg-slate-800 shadow-lg shadow-black/60 active:scale-95 transition-transform text-left ${
                                isToday ? 'ring-2 ring-red-600' : ''
                              }`}
                            >
                              <img
                                src={upcomingPoster}
                                alt={primaryUpcoming.title}
                                className="absolute inset-0 w-full h-full object-cover"
                                loading="lazy"
                              />
                              {(memberColors.length > 0 || upcoming.length > 1) && (
                                <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                              )}

                              {/* Optional watchlist heart at top-right */}
                              {hasWishlistedUpcoming && (
                                <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 z-10 p-1 rounded-full bg-black/65 backdrop-blur-sm shadow-md flex items-center justify-center">
                                  <Heart size={10} className="text-rose-500 fill-rose-500" />
                                </span>
                              )}

                              {/* Bottom overlay: member dots pill (left) + +N badge pill (right) */}
                              {(memberColors.length > 0 || upcoming.length > 1) && (
                                <div className="absolute inset-x-1 sm:inset-x-1.5 bottom-1 sm:bottom-1.5 z-10 flex items-end justify-between gap-1">
                                  {memberColors.length > 0 ? (
                                    <span className="inline-flex items-center gap-0.5 sm:gap-1 bg-black/70 backdrop-blur-sm px-1.5 py-1 rounded-full shadow-lg shadow-black/80 ring-1 ring-white/15">
                                      {memberColors.slice(0, 5).map((m) => (
                                        <span
                                          key={m.personId}
                                          title={m.name}
                                          className="w-1.5 h-1.5 rounded-full"
                                          style={{ backgroundColor: m.color }}
                                        />
                                      ))}
                                      {memberColors.length > 5 && (
                                        <span className="text-[8px] font-bold text-slate-300 leading-none">+</span>
                                      )}
                                    </span>
                                  ) : (
                                    <span />
                                  )}

                                  {upcoming.length > 1 && (
                                    <span className="bg-black/70 backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-lg shadow-black/80 ring-1 ring-white/15 leading-none">
                                      +{upcoming.length - 1}
                                    </span>
                                  )}
                                </div>
                              )}
                            </button>
                          ) : isTier2 ? (
                            /* Tier 2: Date sits above a well-proportioned poster with floating dots pill inside */
                            <button
                              type="button"
                              onClick={() => setSelectedDate(dateStr)}
                              className="w-full h-[92px] sm:h-[138px] py-1 sm:py-1.5 flex flex-col items-center gap-1 rounded-xl hover:bg-white/[0.04] active:bg-white/[0.08] transition-colors"
                            >
                              <span
                                className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-semibold leading-none shrink-0 ${
                                  isToday
                                    ? 'bg-red-600 text-white font-bold'
                                    : isPast
                                    ? 'text-slate-400'
                                    : weekday === 0 || weekday === 6
                                    ? 'text-slate-400'
                                    : 'text-slate-100'
                                }`}
                              >
                                {dayNum}
                              </span>

                              <div className="relative w-[76%] sm:w-[70%] max-w-[54px] sm:max-w-[78px] flex-1 min-h-0 rounded-lg sm:rounded-xl overflow-hidden bg-slate-800 shadow-md shadow-black/60">
                                <img
                                  src={initialPoster}
                                  alt={primaryInitialMovie?.title || ''}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                                {memberColors.length > 0 && (
                                  <>
                                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
                                    <div className="absolute inset-x-0 bottom-1 z-10 flex justify-center px-0.5">
                                      <span className="inline-flex items-center gap-0.5 sm:gap-1 bg-black/70 backdrop-blur-sm px-1.5 py-0.5 rounded-full shadow-lg shadow-black/80 ring-1 ring-white/15">
                                        {memberColors.slice(0, 5).map((m) => (
                                          <span
                                            key={m.personId}
                                            title={m.name}
                                            className="w-1.5 h-1.5 rounded-full"
                                            style={{ backgroundColor: m.color }}
                                          />
                                        ))}
                                        {memberColors.length > 5 && (
                                          <span className="text-[8px] font-bold text-slate-300 leading-none">+</span>
                                        )}
                                      </span>
                                    </div>
                                  </>
                                )}
                              </div>
                            </button>
                          ) : (
                            /* Tier 3 / Empty: Calm iPhone date number + optional colored dots */
                            <button
                              type="button"
                              onClick={() => setSelectedDate(dateStr)}
                              className="w-full h-[92px] sm:h-[138px] py-1 sm:py-1.5 flex flex-col items-center gap-1.5 rounded-xl hover:bg-white/[0.04] active:bg-white/[0.08] transition-colors"
                            >
                              <span
                                className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-semibold leading-none ${
                                  isToday
                                    ? 'bg-red-600 text-white font-bold'
                                    : isPast
                                    ? 'text-slate-500'
                                    : weekday === 0 || weekday === 6
                                    ? 'text-slate-400'
                                    : 'text-slate-100'
                                }`}
                              >
                                {dayNum}
                              </span>

                              {memberColors.length > 0 && (
                                <div className="flex items-center justify-center gap-1 flex-wrap px-1">
                                  {memberColors.slice(0, 5).map((m) => (
                                    <span
                                      key={m.personId}
                                      title={m.name}
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: m.color }}
                                    />
                                  ))}
                                  {memberColors.length > 5 && (
                                    <span className="text-[8px] font-bold text-slate-400 leading-none">+</span>
                                  )}
                                </div>
                              )}
                            </button>
                          )}

                          {/* Subtle Desktop Hover Preview (smart right-edge alignment for Thu–Sat) */}
                          {hasUpcoming && (
                            <div
                              className={`hidden lg:group-hover:flex flex-col gap-2 absolute top-full mt-1 w-60 p-3 rounded-2xl bg-slate-900/95 backdrop-blur-xl shadow-2xl shadow-black/80 z-40 pointer-events-none ${
                                isRightEdge ? 'right-0' : 'left-0'
                              }`}
                            >
                              <p className="text-[11px] font-semibold text-slate-400">
                                {formatDisplayDate(dateStr, language, { short: true })}
                              </p>
                              {upcoming.slice(0, 3).map((m) => (
                                <div key={m.id} className="flex items-center gap-2.5">
                                  <img
                                    src={getPosterUrl(m.poster_path, 'w185')}
                                    alt={m.title}
                                    className="w-8 h-12 rounded object-cover shrink-0 bg-slate-800"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold text-white truncate">{m.title}</p>
                                    {watchlistByTmdbId.has(m.id) && (
                                      <span className="text-[10px] font-medium text-rose-400 inline-flex items-center gap-1 mt-0.5">
                                        <Heart size={9} className="fill-current" /> {t('nav.watchlist')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                              {upcoming.length > 3 && (
                                <p className="text-[10px] text-slate-500 font-medium">
                                  +{upcoming.length - 3} {language === 'th' ? 'เรื่อง' : 'more'}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* Quiet Infinite Scroll Trigger */}
        <div ref={bottomSentinelRef} className="py-10 flex items-center justify-center">
          {loadingFuture && <Loader2 className="animate-spin text-slate-500" size={22} />}
        </div>
      </div>

      {/* Minimal Day Detail Modal */}
      <Modal
        isOpen={!!selectedDate}
        onClose={() => setSelectedDate(null)}
        maxWidth="lg"
        title={selectedDate ? formatDisplayDate(selectedDate, language, { includeWeekday: true }) : ''}
      >
        {selectedDate && (
          <div className="px-5 pb-5 pt-2 overflow-y-auto flex-1 space-y-6">
            {/* Section 1: Upcoming TH Releases */}
            {selectedDayUpcoming.length > 0 && (
              <section>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  {t('calendar.upcoming_section')}
                </h3>
                <div className="divide-y divide-white/[0.06]">
                  {selectedDayUpcoming.map((movie) => {
                    const isWish = watchlistByTmdbId.has(movie.id);
                    const isToggling = togglingTmdbId === movie.id;
                    const poster = getPosterUrl(movie.poster_path, 'w185');
                    return (
                      <div key={movie.id} className="flex items-center gap-3.5 py-3">
                        <div className="w-12 aspect-[2/3] rounded-lg overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                          {poster ? (
                            <img src={poster} alt={movie.title} className="w-full h-full object-cover" />
                          ) : (
                            <ImageOff size={16} />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-white text-sm leading-snug line-clamp-1">
                            {movie.title || movie.original_title}
                          </h4>
                          {movie.overview && (
                            <p className="text-xs text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                              {movie.overview}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleWatchlist(movie)}
                          disabled={isToggling}
                          aria-label={isWish ? t('watchlist.remove') : t('nav.watchlist')}
                          className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                            isWish
                              ? 'text-rose-500 bg-rose-500/15'
                              : 'text-slate-400 hover:text-white bg-white/[0.06]'
                          }`}
                        >
                          {isToggling ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <Heart size={16} className={isWish ? 'fill-current' : ''} />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Section 2: Movies Watched on this Day */}
            <section>
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                {t('calendar.watched_section')}
              </h3>

              {selectedDayLogsGrouped.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  {t('calendar.empty_day')}
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {selectedDayLogsGrouped.map(({ movie, logs }) => {
                    const fullMovie = movie.id ? movieById.get(movie.id) : undefined;
                    return (
                      <div key={movie.id} className="py-3 space-y-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (movie.id) {
                              setSelectedDate(null);
                              navigate('/movies/detail', { id: movie.id });
                            }
                          }}
                          className="w-full flex items-center gap-3.5 text-left group"
                        >
                          <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                            {movie.poster_url ? (
                              <img src={movie.poster_url} alt={movie.title || ''} className="w-full h-full object-cover" />
                            ) : (
                              <ImageOff size={15} />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-white group-hover:text-red-400 text-sm line-clamp-1 transition-colors">
                              {movie.title}
                            </p>
                            {movie.average_score ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 mt-0.5">
                                <Star size={11} className="fill-current" />
                                {movie.average_score.toFixed(1)}
                              </span>
                            ) : null}
                          </div>
                          <ChevronRight size={16} className="text-slate-600 group-hover:text-slate-300 shrink-0" />
                        </button>

                        <div className="flex flex-wrap gap-1.5 pl-[58px]">
                          {logs.map((log) => {
                            const info = personById.get(log.person_id);
                            const color = info?.color || getPersonColor({ id: log.person_id, color: log.people?.color });
                            const personScore = fullMovie?.scoreList?.find((s) => s.person_id === log.person_id)?.score;
                            return (
                              <span
                                key={log.id}
                                className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-0.5 rounded-full bg-white/[0.06] text-xs font-medium text-slate-200"
                              >
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                <span>{info?.name || log.people?.name}</span>
                                {personScore !== undefined && (
                                  <span className="text-slate-400">{personScore.toFixed(1)}</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWatchLog(log)}
                                  disabled={deletingLogId === log.id}
                                  aria-label={t('common.delete')}
                                  className="w-4 h-4 rounded-full hover:bg-white/10 text-slate-500 hover:text-white flex items-center justify-center transition-colors disabled:opacity-50"
                                >
                                  {deletingLogId === log.id ? (
                                    <Loader2 size={10} className="animate-spin" />
                                  ) : (
                                    <X size={10} />
                                  )}
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Single Flat Action Button */}
            <button
              type="button"
              onClick={() => setShowLogModal(true)}
              className="w-full py-3 rounded-full bg-red-600 hover:bg-red-500 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
            >
              <Plus size={16} />
              {t('calendar.log_watch_btn')}
            </button>
          </div>
        )}
      </Modal>

      {/* Stacked LogWatchModal (from Library ONLY, Option A scoring rule) */}
      {selectedDate && (
        <LogWatchModal
          isOpen={showLogModal}
          onClose={() => setShowLogModal(false)}
          dateStr={selectedDate}
        />
      )}
    </div>
  );
};
