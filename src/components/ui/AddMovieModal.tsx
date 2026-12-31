import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Loader2,
  Film,
  ImageOff,
  ChevronLeft,
  AlertCircle,
  PlusCircle,
  Users,
  CheckCircle2,
  Star,
  Heart,
  Calendar as CalendarIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { dbService } from '../../services/dbService';
import { tmdbService, getPosterUrl } from '../../services/tmdbService';
import type { Movie, TmdbMovie } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { useApp } from '../../contexts/AppContext';
import { getLocalDateString, formatDisplayDate } from '../../utils/date';
import { getPersonColor } from '../../utils/colors';
import { Modal } from './Modal';

export interface AddMovieModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMovie?: Partial<Movie> | null;
  defaultDate?: string;
  onSaved?: () => void;
}

export const AddMovieModal: React.FC<AddMovieModalProps> = ({
  isOpen,
  onClose,
  initialMovie = null,
  defaultDate,
  onSaved,
}) => {
  const { t, language } = useLanguage();
  const { movies, people, watchlist, refreshData, refreshWatchlist } = useApp();

  const [step, setStep] = useState<1 | 2>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TmdbMovie[]>([]);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [error, setError] = useState('');
  const [selectedMovie, setSelectedMovie] = useState<Partial<Movie> | null>(null);
  const [togglingWatchlistId, setTogglingWatchlistId] = useState<number | null>(null);

  const [scores, setScores] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [watchedDate, setWatchedDate] = useState<string>(defaultDate || getLocalDateString());
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const todayStr = getLocalDateString();

  // Reset modal state whenever opened
  useEffect(() => {
    if (isOpen) {
      setError('');
      setScores({});
      setComments({});
      setWatchedDate(defaultDate || getLocalDateString());
      setShowConfirmModal(false);
      setSubmitting(false);

      if (initialMovie) {
        setSelectedMovie(initialMovie);
        setStep(2);
      } else {
        setSelectedMovie(null);
        setSearchQuery('');
        setSearchResults([]);
        setStep(1);
      }
    }
  }, [isOpen, initialMovie, defaultDate]);

  const libraryTmdbIds = useMemo(() => {
    return new Set(movies.map((m) => m.tmdb_id).filter((id): id is number => typeof id === 'number'));
  }, [movies]);

  const watchlistByTmdbId = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of watchlist) {
      map.set(item.tmdb_id, item.id);
    }
    return map;
  }, [watchlist]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setLoadingSearch(true);
    setError('');
    setSearchResults([]);

    try {
      const results = await tmdbService.searchMovies(searchQuery.trim(), language);
      if (results.length > 0) {
        setSearchResults(results);
      } else {
        setError(t('add_movie.no_results'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg === 'TMDB API key not configured' ? t('add_movie.tmdb_error') : t('error.connection'));
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleSelectMovieForRating = (movie: TmdbMovie) => {
    if (libraryTmdbIds.has(movie.id)) {
      setError(t('add_movie.already_exists'));
      return;
    }
    setSelectedMovie({
      tmdb_id: movie.id,
      title: movie.title || movie.original_title,
      original_title: movie.original_title,
      release_date: movie.release_date || undefined,
      release_year: movie.release_date ? parseInt(movie.release_date.substring(0, 4), 10) : undefined,
      poster_url: getPosterUrl(movie.poster_path, 'w500'),
      overview: movie.overview,
    });
    setStep(2);
    setError('');
  };

  const handleToggleWatchlist = async (movie: TmdbMovie) => {
    setTogglingWatchlistId(movie.id);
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
      setTogglingWatchlistId(null);
    }
  };

  const validateAndShowConfirm = () => {
    const validScores = Object.entries(scores).filter(([, val]) => val !== '' && val !== null);
    if (validScores.length === 0) {
      setError(t('add_movie.min_rating'));
      return;
    }
    setError('');
    setShowConfirmModal(true);
  };

  const handleSaveMovie = async () => {
    if (!selectedMovie) return;
    setShowConfirmModal(false);

    const validScores = Object.entries(scores)
      .filter(([, val]) => val !== '' && val !== null)
      .map(([personId, val]) => ({
        person_id: Number(personId),
        score: parseFloat(val),
        comment: comments[personId]?.trim() || undefined,
      }));

    if (validScores.length === 0) {
      setError(t('add_movie.min_rating'));
      return;
    }

    setSubmitting(true);
    setError('');

    const sum = validScores.reduce((acc, curr) => acc + curr.score, 0);
    const average = parseFloat((sum / validScores.length).toFixed(2));

    try {
      await dbService.addMovieWithScores(
        { ...selectedMovie, average_score: average },
        validScores,
        watchedDate || todayStr
      );
      await refreshData();
      toast.success(t('add_movie.saved_toast'));
      onSaved?.();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('error.save_movie');
      setError(msg);
      setSubmitting(false);
    }
  };

  const isToday = watchedDate === todayStr;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        maxWidth={step === 1 ? '3xl' : '2xl'}
        disableClose={submitting}
        title={step === 1 ? t('add_movie.title') : t('add_movie.rate_title')}
        subtitle={step === 1 ? t('add_movie.desc') : t('add_movie.rating_desc')}
        icon={step === 1 ? <Film size={16} /> : <Star size={16} className="fill-current" />}
      >
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3.5 rounded-2xl flex items-center gap-3 text-sm font-bold">
              <AlertCircle size={18} className="shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {/* STEP 1: Search TMDB */}
          {step === 1 && (
            <div className="space-y-4">
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    type="text"
                    autoFocus
                    placeholder={t('add_movie.search_placeholder')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-800/80 border border-slate-700/80 rounded-full pl-10 pr-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 font-medium"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loadingSearch || !searchQuery.trim()}
                  className="px-5 py-3 bg-gradient-to-br from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 text-white font-bold rounded-full text-sm transition-all active:scale-95 disabled:opacity-50 shrink-0 flex items-center gap-2"
                >
                  {loadingSearch ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  <span className="hidden sm:inline">{t('add_movie.search_btn')}</span>
                </button>
              </form>

              {loadingSearch && (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
                  <Loader2 className="animate-spin text-red-500" size={32} />
                  <span className="text-sm font-medium">{t('add_movie.searching')}</span>
                </div>
              )}

              {!loadingSearch && searchResults.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {searchResults.map((movie) => {
                    const inLibrary = libraryTmdbIds.has(movie.id);
                    const inWatchlist = watchlistByTmdbId.has(movie.id);
                    const isToggling = togglingWatchlistId === movie.id;
                    const poster = getPosterUrl(movie.poster_path, 'w185');

                    return (
                      <div
                        key={movie.id}
                        className="flex gap-3 p-3 bg-slate-800/50 border border-slate-700/50 rounded-2xl hover:border-slate-600/80 transition-colors"
                      >
                        <div className="w-16 h-24 rounded-xl overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center text-slate-600">
                          {poster ? (
                            <img src={poster} alt={movie.title} className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <ImageOff size={20} />
                          )}
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div>
                            <h3 className="font-bold text-white text-sm line-clamp-2 leading-snug">
                              {movie.title || movie.original_title}
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5 font-medium">
                              {movie.release_date ? formatDisplayDate(movie.release_date, language, { short: true }) : '—'}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 mt-2">
                            {inLibrary ? (
                              <span className="flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full">
                                <CheckCircle2 size={13} />
                                {t('add_movie.in_library')}
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSelectMovieForRating(movie)}
                                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-full text-xs font-bold transition-all active:scale-95"
                                >
                                  <PlusCircle size={13} />
                                  {t('add_movie.add_to_library')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleWatchlist(movie)}
                                  disabled={isToggling}
                                  title={t('nav.watchlist')}
                                  className={`p-2 rounded-full border transition-all active:scale-90 shrink-0 ${
                                    inWatchlist
                                      ? 'bg-rose-500/20 border-rose-500/50 text-rose-400'
                                      : 'bg-slate-900/80 border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/40'
                                  }`}
                                >
                                  {isToggling ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : (
                                    <Heart size={14} className={inWatchlist ? 'fill-current' : ''} />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!loadingSearch && searchResults.length === 0 && !error && (
                <div className="py-10 text-center text-slate-500">
                  <Film size={40} className="mx-auto mb-3 opacity-30" />
                  <p className="text-sm font-medium">{t('add_movie.search_placeholder')}</p>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Rate & Save (with default Today watch date) */}
          {step === 2 && selectedMovie && (
            <div className="space-y-4">
              {!initialMovie && (
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-white transition-colors"
                >
                  <ChevronLeft size={16} />
                  {language === 'th' ? 'กลับไปค้นหาเรื่องอื่น' : 'Back to search'}
                </button>
              )}

              {/* Compact Selected Movie Header */}
              <div className="flex gap-3.5 items-center p-3.5 bg-slate-800/50 border border-slate-700/50 rounded-2xl">
                <div className="w-14 h-20 rounded-xl overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center text-slate-600">
                  {selectedMovie.poster_url ? (
                    <img src={selectedMovie.poster_url} alt={selectedMovie.title || ''} className="w-full h-full object-cover" />
                  ) : (
                    <ImageOff size={20} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-black text-white text-base sm:text-lg leading-snug line-clamp-2">
                    {selectedMovie.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    {selectedMovie.release_year && (
                      <span className="text-xs font-bold text-slate-400 bg-slate-900/70 px-2.5 py-0.5 rounded-full">
                        {selectedMovie.release_year}
                      </span>
                    )}
                    {selectedMovie.release_date && (
                      <span className="text-xs font-medium text-slate-400">
                        {formatDisplayDate(selectedMovie.release_date, language, { short: true })}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Watch Date Picker (Defaults cleanly to Today) */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 bg-slate-800/40 border border-slate-700/50 rounded-2xl">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center">
                    <CalendarIcon size={15} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t('add_movie.watch_date')}</p>
                    <p className="text-sm font-bold text-white">
                      {isToday ? `${t('common.today')} · ` : ''}
                      {formatDisplayDate(watchedDate, language, { short: true })}
                    </p>
                  </div>
                </div>
                <input
                  type="date"
                  value={watchedDate}
                  onChange={(e) => setWatchedDate(e.target.value || todayStr)}
                  className="bg-slate-900 border border-slate-700 rounded-full px-3.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-red-500 cursor-pointer [color-scheme:dark]"
                />
              </div>

              {/* Family Member Ratings */}
              {people.length === 0 ? (
                <div className="p-6 text-center bg-slate-800/30 rounded-2xl border border-slate-700/40">
                  <Users size={32} className="mx-auto text-slate-500 mb-2" />
                  <p className="text-sm text-slate-400 font-medium">{t('add_movie.no_people')}</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {people.map((person, index) => {
                    const color = getPersonColor(person, index);
                    const val = scores[String(person.id)] || '';
                    return (
                      <div
                        key={person.id}
                        className="p-3 bg-slate-800/40 border border-slate-700/50 rounded-2xl space-y-2"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0"
                            style={{ backgroundColor: `${color}28`, border: `2px solid ${color}`, color }}
                          >
                            {person.name.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-bold text-white text-sm flex-1 truncate flex items-center gap-2">
                            {person.name}
                          </span>
                          <select
                            value={val}
                            onChange={(e) => setScores((prev) => ({ ...prev, [String(person.id)]: e.target.value }))}
                            className="bg-slate-900 border border-slate-700 text-white rounded-full px-3.5 py-1.5 text-xs font-bold focus:outline-none focus:border-red-500 cursor-pointer"
                          >
                            <option value="">{t('add_movie.rate_placeholder')}</option>
                            {Array.from({ length: 20 }, (_, i) => 10.0 - i * 0.5).map((s) => (
                              <option key={s} value={s}>
                                {s.toFixed(1)}
                              </option>
                            ))}
                          </select>
                        </div>
                        {val !== '' && (
                          <input
                            type="text"
                            placeholder={t('add_movie.comment_placeholder')}
                            value={comments[String(person.id)] || ''}
                            onChange={(e) => setComments((prev) => ({ ...prev, [String(person.id)]: e.target.value }))}
                            className="w-full bg-slate-900/80 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm rounded-full transition-all active:scale-95 disabled:opacity-50"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={validateAndShowConfirm}
                  disabled={submitting || people.length === 0}
                  className="px-6 py-2.5 bg-gradient-to-br from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 text-white font-black text-sm rounded-full transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-red-900/30"
                >
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  {submitting ? t('add_movie.saving_btn') : t('add_movie.save_btn')}
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Stacked Confirmation Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        maxWidth="sm"
        disableClose={submitting}
        ariaLabel={t('movie_detail.confirm_score_title')}
      >
        <div className="p-6 flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-500 mb-4 border border-amber-500/20">
            <Star size={26} className="fill-current" />
          </div>
          <h2 className="text-lg font-black text-white mb-2">{t('movie_detail.confirm_score_title')}</h2>
          <p className="text-xs text-slate-400 mb-3 flex items-center gap-1.5">
            <CalendarIcon size={13} />
            {isToday ? `${t('common.today')} · ` : ''}
            {formatDisplayDate(watchedDate, language, { short: true })}
          </p>
          <div className="text-slate-300 text-sm mb-6 flex flex-wrap gap-2 justify-center">
            {Object.entries(scores)
              .filter(([, val]) => val !== '' && val !== null)
              .map(([personId, val]) => {
                const idx = people.findIndex((p) => String(p.id) === personId);
                const person = people[idx];
                const color = getPersonColor(person, idx >= 0 ? idx : 0);
                return (
                  <span
                    key={personId}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                    {person?.name}: <span className="text-amber-400">{val}/10</span>
                  </span>
                );
              })}
          </div>
          <div className="flex justify-center gap-3 w-full">
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              disabled={submitting}
              className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm rounded-full transition-all active:scale-95 border border-slate-700/50 disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleSaveMovie}
              disabled={submitting}
              className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm rounded-full transition-all active:scale-95 shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : null}
              {t('movie_detail.confirm')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
