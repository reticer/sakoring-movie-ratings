import React, { useState, useMemo } from 'react';
import {
  Heart,
  Plus,
  Search,
  Loader2,
  ImageOff,
  Check,
  AlertCircle,
  X,
  Calendar as CalendarIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../contexts/AppContext';
import { useLanguage } from '../contexts/LanguageContext';
import { dbService } from '../services/dbService';
import { tmdbService, getPosterUrl } from '../services/tmdbService';
import type { TmdbMovie, WatchlistItem } from '../types';
import { daysUntil, formatDisplayDate, getLocalDateString } from '../utils/date';
import { Modal } from '../components/ui/Modal';

export const Watchlist: React.FC = () => {
  const { t, language } = useLanguage();
  const { watchlist, movies, people, needsMigration, refreshWatchlist, refreshData } = useApp();

  const [filterText, setFilterText] = useState('');
  const [removingId, setRemovingId] = useState<number | null>(null);

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TmdbMovie[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [togglingTmdbId, setTogglingTmdbId] = useState<number | null>(null);

  const [movieToRate, setMovieToRate] = useState<WatchlistItem | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [newScore, setNewScore] = useState('');
  const [newWatchDate, setNewWatchDate] = useState(() => getLocalDateString());
  const [newComment, setNewComment] = useState('');
  const [isSavingScore, setIsSavingScore] = useState(false);
  const [rateError, setRateError] = useState('');

  const todayStr = getLocalDateString();

  const libraryTmdbIds = useMemo(
    () => new Set(movies.map((m) => m.tmdb_id).filter((id): id is number => typeof id === 'number')),
    [movies]
  );

  const watchlistByTmdbId = useMemo(() => {
    const map = new Map<number, WatchlistItem>();
    for (const item of watchlist) {
      map.set(item.tmdb_id, item);
    }
    return map;
  }, [watchlist]);

  const filteredWatchlist = useMemo(() => {
    if (!filterText.trim()) return watchlist;
    const lower = filterText.toLowerCase();
    return watchlist.filter(
      (item) =>
        item.title.toLowerCase().includes(lower) ||
        (item.original_title && item.original_title.toLowerCase().includes(lower))
    );
  }, [watchlist, filterText]);

  const handleSearchTmdb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError('');
    setSearchResults([]);
    try {
      const results = await tmdbService.searchMovies(searchQuery.trim(), language);
      if (results.length > 0) {
        setSearchResults(results);
      } else {
        setSearchError(t('add_movie.no_results'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setSearchError(msg === 'TMDB API key not configured' ? t('add_movie.tmdb_error') : t('error.connection'));
    } finally {
      setSearching(false);
    }
  };

  const handleToggleTmdb = async (movie: TmdbMovie) => {
    setTogglingTmdbId(movie.id);
    try {
      const existing = watchlistByTmdbId.get(movie.id);
      if (existing) {
        await dbService.removeFromWatchlist(existing.id, movie.title || movie.original_title);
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
  };

  const handleRemoveItem = async (item: WatchlistItem) => {
    setRemovingId(item.id);
    try {
      await dbService.removeFromWatchlist(item.id, item.title);
      toast.success(t('watchlist.removed_toast'));
      await refreshWatchlist();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('error.generic');
      toast.error(msg);
    } finally {
      setRemovingId(null);
    }
  };

  const openMarkWatched = (item: WatchlistItem) => {
    setMovieToRate(item);
    setSelectedPersonId('');
    setNewScore('');
    setNewWatchDate(getLocalDateString());
    setNewComment('');
    setRateError('');
  };

  const closeRateModal = () => {
    setMovieToRate(null);
    setSelectedPersonId('');
    setNewScore('');
    setNewComment('');
    setRateError('');
  };

  const handleSaveWatchlistRating = async () => {
    if (!movieToRate || !selectedPersonId || !newScore) return;
    setIsSavingScore(true);
    setRateError('');
    try {
      const personIdNum = Number(selectedPersonId);
      const scoreNum = Number(newScore);
      const commentTrimmed = newComment.trim() || undefined;
      const existing = movies.find((m) => m.tmdb_id === movieToRate.tmdb_id);

      if (existing) {
        await dbService.addScore(
          {
            movie_id: existing.id,
            person_id: personIdNum,
            score: scoreNum,
            comment: commentTrimmed,
          },
          newWatchDate,
          movieToRate.title
        );
        await dbService.removeFromWatchlist(movieToRate.id, movieToRate.title);
      } else {
        await dbService.addMovieWithScores(
          {
            tmdb_id: movieToRate.tmdb_id,
            title: movieToRate.title,
            original_title: movieToRate.original_title,
            release_date: movieToRate.release_date,
            release_year:
              movieToRate.release_year ||
              (movieToRate.release_date
                ? parseInt(movieToRate.release_date.substring(0, 4), 10)
                : undefined),
            poster_url: movieToRate.poster_url,
            overview: movieToRate.overview,
          },
          [
            {
              person_id: personIdNum,
              score: scoreNum,
              comment: commentTrimmed,
            },
          ],
          newWatchDate
        );
      }

      await refreshData();
      toast.success(language === 'th' ? 'บันทึกคะแนนเรียบร้อย' : 'Rating saved');
      closeRateModal();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('error.generic');
      setRateError(msg);
      toast.error(msg);
    } finally {
      setIsSavingScore(false);
    }
  };

  const getCountdownLabel = (releaseDate?: string): string | null => {
    if (!releaseDate) return null;
    const diff = daysUntil(releaseDate, todayStr);
    if (diff > 0) return t('watchlist.days_left').replace('{n}', String(diff));
    if (diff === 0) return t('watchlist.today_release');
    return null;
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full pb-36">
      {/* Unified Header matching Movies & Calendar */}
      <header className="mb-6 md:mb-8">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl md:text-5xl font-black text-slate-50 tracking-tight leading-tight">
              {t('watchlist.title')}
            </h1>
            <p className="text-sm md:text-base text-slate-400 font-medium mt-1">
              {language === 'th' ? 'จำนวนภาพยนตร์ที่อยากดูทั้งหมด' : 'Total Watchlist Movies'}: {watchlist.length}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSearchResults([]);
              setSearchError('');
              setShowSearchModal(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 md:px-5 md:py-3 bg-red-600 hover:bg-red-500 text-white font-bold text-sm rounded-full transition-colors active:scale-95 shrink-0"
          >
            <Plus size={16} strokeWidth={2.5} />
            {language === 'th' ? 'เพิ่ม' : 'Add'}
          </button>
        </div>

        {watchlist.length > 0 && (
          <div className="mt-4 md:mt-5 relative group w-full sm:w-64">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-red-500 transition-colors" size={18} />
            <input
              type="text"
              placeholder={t('watchlist.search_saved')}
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="w-full bg-slate-900/80 border border-slate-700/80 rounded-xl md:rounded-2xl pl-10 pr-4 py-2.5 md:py-3 text-sm md:text-base text-white focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-all shadow-inner font-medium placeholder:text-slate-500"
            />
          </div>
        )}
      </header>

      {needsMigration && (
        <div className="mb-6 py-3 px-4 rounded-xl bg-amber-500/10 text-amber-300 text-xs flex items-start gap-2.5">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <p>{t('calendar.migration_notice')}</p>
        </div>
      )}

      {/* Poster-First Apple TV / Letterboxd Grid (Zero card borders) */}
      {filteredWatchlist.length === 0 ? (
        <div className="py-24 text-center">
          <Heart className="w-10 h-10 text-slate-700 mx-auto mb-3" />
          <p className="text-base font-semibold text-slate-300 mb-1">{t('watchlist.empty')}</p>
          <p className="text-sm text-slate-500 max-w-xs mx-auto mb-6">{t('watchlist.empty_desc')}</p>
          <button
            type="button"
            onClick={() => setShowSearchModal(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-full font-bold text-sm transition-colors active:scale-95"
          >
            <Plus size={15} strokeWidth={2.5} />
            {t('watchlist.add_btn')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-7">
          {filteredWatchlist.map((item) => {
            const countdown = getCountdownLabel(item.release_date);
            return (
              <div key={item.id} className="flex flex-col">
                <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-slate-800/60 flex items-center justify-center text-slate-600">
                  {item.poster_url ? (
                    <img
                      src={item.poster_url}
                      alt={item.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <ImageOff size={24} />
                  )}

                  {countdown && (
                    <span className="absolute top-2 left-2 bg-black/65 backdrop-blur-md text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                      {countdown}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveItem(item)}
                    disabled={removingId === item.id}
                    aria-label={t('watchlist.remove')}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 backdrop-blur-md hover:bg-red-600 text-white flex items-center justify-center transition-colors disabled:opacity-50"
                  >
                    {removingId === item.id ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <X size={13} />
                    )}
                  </button>
                </div>

                <h3 className="mt-2.5 text-sm font-semibold text-white line-clamp-1">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                  {item.release_date
                    ? formatDisplayDate(item.release_date, language, { short: true })
                    : `${t('watchlist.added_on')} ${formatDisplayDate(item.created_at.substring(0, 10), language, { short: true })}`}
                </p>

                <button
                  type="button"
                  onClick={() => openMarkWatched(item)}
                  className="mt-2.5 w-full py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-slate-200 text-xs font-semibold transition-colors active:scale-[0.98]"
                >
                  {language === 'th' ? 'ดูแล้ว · ให้คะแนน' : 'Watched · Rate'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Minimal Search Modal */}
      <Modal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        maxWidth="lg"
        title={t('watchlist.search_modal_title')}
      >
        <div className="px-5 pb-5 pt-3 overflow-y-auto flex-1 space-y-4">
          <form onSubmit={handleSearchTmdb} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input
                type="text"
                autoFocus
                placeholder={t('add_movie.search_placeholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/[0.06] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-white/20 font-medium"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl text-sm transition-colors disabled:opacity-50 shrink-0"
            >
              {searching ? <Loader2 size={16} className="animate-spin" /> : t('add_movie.search_btn')}
            </button>
          </form>

          {searchError && (
            <div className="bg-red-500/10 text-red-400 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={15} />
              {searchError}
            </div>
          )}

          {searching && (
            <div className="py-10 flex justify-center">
              <Loader2 className="animate-spin text-slate-500" size={26} />
            </div>
          )}

          {!searching && searchResults.length > 0 && (
            <div className="divide-y divide-white/[0.06] max-h-[55vh] overflow-y-auto">
              {searchResults.map((movie) => {
                const inLibrary = libraryTmdbIds.has(movie.id);
                const inWatchlist = watchlistByTmdbId.has(movie.id);
                const isToggling = togglingTmdbId === movie.id;
                const poster = getPosterUrl(movie.poster_path, 'w185');

                return (
                  <div key={movie.id} className="flex items-center gap-3.5 py-3">
                    <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                      {poster ? (
                        <img src={poster} alt={movie.title} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <ImageOff size={15} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-white text-sm line-clamp-1">
                        {movie.title || movie.original_title}
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {movie.release_date ? formatDisplayDate(movie.release_date, language, { short: true }) : '—'}
                      </p>
                    </div>
                    {inLibrary ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 shrink-0">
                        <Check size={14} />
                        {t('add_movie.in_library')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleTmdb(movie)}
                        disabled={isToggling}
                        aria-label={inWatchlist ? t('watchlist.remove') : t('watchlist.add_btn')}
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                          inWatchlist
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-white/[0.06] text-slate-400 hover:text-white'
                        }`}
                      >
                        {isToggling ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Heart size={16} className={inWatchlist ? 'fill-current' : ''} />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Mark as Watched -> Classic single-form "เพิ่มคะแนน" modal */}
      <Modal
        isOpen={!!movieToRate}
        onClose={closeRateModal}
        maxWidth="sm"
        disableClose={isSavingScore}
        title={t('movie_detail.add_rating')}
        subtitle={movieToRate?.title}
      >
        <div className="px-5 pb-5 pt-3 space-y-4">
          {rateError && (
            <div className="flex items-center gap-2 text-red-400 text-xs font-medium bg-red-500/10 px-3.5 py-2.5 rounded-xl">
              <AlertCircle size={14} className="shrink-0" /> {rateError}
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-400 mb-1.5 block">
              {t('movie_detail.select_member')}
            </label>
            <select
              value={selectedPersonId}
              onChange={(e) => setSelectedPersonId(e.target.value)}
              className="w-full bg-white/[0.06] text-white rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-white/25 cursor-pointer"
            >
              <option value="" className="bg-slate-900">{t('movie_detail.select_member')}</option>
              {people.map((p) => (
                <option key={p.id} value={p.id} className="bg-slate-900">{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 mb-1.5 block">
              {t('movie_detail.select_score')}
            </label>
            <select
              value={newScore}
              onChange={(e) => setNewScore(e.target.value)}
              className="w-full bg-white/[0.06] text-white rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-white/25 cursor-pointer"
            >
              <option value="" className="bg-slate-900">{t('movie_detail.select_score')}</option>
              {Array.from({ length: 20 }, (_, i) => 10.0 - i * 0.5).map((val) => (
                <option key={val} value={val} className="bg-slate-900">{val.toFixed(1)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 mb-1.5 block">
              {t('add_movie.watch_date')}
            </label>
            <div className="flex items-center gap-2 bg-white/[0.06] rounded-xl px-3.5 py-2.5">
              <CalendarIcon size={15} className="text-slate-400 shrink-0" />
              <span className="text-xs font-medium text-slate-200 flex-1">
                {newWatchDate === getLocalDateString() ? `${t('common.today')} · ` : ''}
                {formatDisplayDate(newWatchDate, language, { short: true })}
              </span>
              <input
                type="date"
                value={newWatchDate}
                onChange={(e) => setNewWatchDate(e.target.value || getLocalDateString())}
                className="bg-black/40 text-white rounded-lg px-2 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-white/25 [color-scheme:dark]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 mb-1.5 block">
              {t('movie_detail.comment_placeholder')}
            </label>
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder={language === 'th' ? 'ความคิดเห็น (ไม่บังคับ)' : 'Optional comment'}
              rows={3}
              className="w-full bg-white/[0.06] text-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-white/25 resize-none placeholder:text-slate-500"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveWatchlistRating}
            disabled={isSavingScore || !selectedPersonId || !newScore}
            className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 text-white py-3 rounded-full font-bold transition-colors active:scale-[0.98] disabled:opacity-40 text-sm"
          >
            {isSavingScore && <Loader2 size={15} className="animate-spin" />}
            {t('movie_detail.submit')}
          </button>
        </div>
      </Modal>
    </div>
  );
};
