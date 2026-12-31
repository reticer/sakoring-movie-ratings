import React, { useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import { AlertCircle, ChevronLeft, ImageOff, Trash2, Plus, Loader2, Star, Calendar as CalendarIcon } from 'lucide-react';
import { dbService } from '../services/dbService';
import type { Movie, Person } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { getLocalDateString, formatDisplayDate } from '../utils/date';
import { getPersonColor } from '../utils/colors';
import { Modal } from '../components/ui/Modal';

export const MovieDetail: React.FC = () => {
  const { t, language } = useLanguage();
  const { activeMovieId: id, navigate, refreshData } = useApp();
  const [movie, setMovie] = useState<Movie | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isAddingScore, setIsAddingScore] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [selectedPersonId, setSelectedPersonId] = useState<string>('');
  const [newScore, setNewScore] = useState<string>('');
  const [newComment, setNewComment] = useState<string>('');
  const [newWatchDate, setNewWatchDate] = useState<string>(getLocalDateString());
  const [isSaving, setIsSaving] = useState(false);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (id) loadMovieData(Number(id));
  }, [id]);

  const loadMovieData = async (movieId: number) => {
    try {
      setLoading(true);
      const [data, allPeople] = await Promise.all([
        dbService.getMovieById(movieId),
        dbService.getPeople(),
      ]);
      setMovie(data);
      setPeople(allPeople);
    } catch {
      setError('Failed to load movie details.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddScoreClick = () => {
    if (!movie || !id || !selectedPersonId || !newScore) return;
    setShowConfirmModal(true);
  };

  const executeAddScore = async () => {
    setShowConfirmModal(false);
    try {
      setIsSaving(true);
      const pId = Number(selectedPersonId);
      const scoreVal = parseFloat(newScore);
      await dbService.addScore(
        {
          movie_id: Number(id),
          person_id: pId,
          score: scoreVal,
          comment: newComment.trim() || undefined,
        },
        newWatchDate || getLocalDateString(),
        movie?.title
      );
      const currentScores = movie?.scoreList?.map((s) => s.score) || [];
      const allScores = [...currentScores, scoreVal];
      const newAvg = parseFloat((allScores.reduce((a, b) => a + b, 0) / allScores.length).toFixed(2));
      await dbService.updateMovieDetails(Number(id), { average_score: newAvg });
      await Promise.all([loadMovieData(Number(id)), refreshData()]);
      setIsAddingScore(false);
      setSelectedPersonId('');
      setNewScore('');
      setNewComment('');
      setNewWatchDate(getLocalDateString());
      setError('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError('Error adding score: ' + msg);
    } finally {
      setIsSaving(false);
    }
  };

  const unratedPeople = people.filter((p) => !movie?.scoreList?.find((s) => s.person_id === p.id));

  const handleDeleteMovie = async () => {
    if (!movie) return;
    try {
      setIsDeleting(true);
      await dbService.deleteMovie(movie.id, movie.title);
      await refreshData();
      navigate('/movies');
    } catch {
      setError('Failed to delete movie.');
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <Loader2 className="animate-spin text-red-600" size={44} />
      </div>
    );
  }

  if (error && !movie) {
    return (
      <div className="p-10 max-w-lg mx-auto text-center mt-32">
        <AlertCircle size={48} className="mx-auto text-red-500 mb-4" />
        <h3 className="text-xl font-bold text-white mb-2">Error</h3>
        <p className="text-slate-400 text-sm mb-6">{error}</p>
        <button
          onClick={() => navigate('/movies')}
          className="bg-white/[0.08] hover:bg-white/[0.14] text-white px-6 py-2.5 rounded-full font-semibold text-sm transition-colors"
        >
          {t('common.back')}
        </button>
      </div>
    );
  }

  if (!movie) return null;

  const bgImage = movie.poster_url?.replace('w500', 'original') || movie.poster_url;
  const scoreColor = (s: number) => (s >= 8 ? 'text-amber-400' : s >= 5 ? 'text-slate-200' : 'text-red-400');

  return (
    <div className="relative min-h-screen bg-slate-900 pb-36">
      {/* Subtle Blurred Backdrop fading smoothly into pure #0a0a0a */}
      <div className="absolute top-0 left-0 right-0 h-[52vh] z-0 overflow-hidden pointer-events-none">
        {bgImage && (
          <img
            src={bgImage}
            alt=""
            className="w-full h-full object-cover opacity-20 blur-3xl scale-110"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/40 via-slate-900/80 to-slate-900" />
      </div>

      {/* Content */}
      <div className="relative z-10 max-w-4xl mx-auto px-4 md:px-8 pt-4 md:pt-8">
        {/* Back button */}
        <button
          type="button"
          onClick={() => navigate('/movies')}
          className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors text-sm font-semibold mb-6 group"
        >
          <ChevronLeft size={18} className="group-hover:-translate-x-0.5 transition-transform" />
          {t('common.back')}
        </button>

        {/* Clean Apple TV / Letterboxd Hero */}
        <div className="flex flex-col md:flex-row gap-6 md:gap-10 mb-10">
          {/* Poster */}
          <div className="shrink-0 mx-auto md:mx-0 w-44 sm:w-48 md:w-56">
            {movie.poster_url ? (
              <img
                src={movie.poster_url}
                alt={movie.title}
                className="w-full rounded-2xl shadow-2xl shadow-black/75"
              />
            ) : (
              <div className="w-full aspect-[2/3] bg-slate-800 rounded-2xl flex flex-col items-center justify-center text-slate-600">
                <ImageOff size={36} className="mb-2" />
                <span className="text-xs font-semibold uppercase tracking-wider">No Poster</span>
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 flex flex-col justify-end text-center md:text-left">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white leading-tight tracking-tight mb-3">
              {movie.title}
            </h1>

            {/* Clean inline metadata row (no boxed pill or glow) */}
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-3 gap-y-1 text-sm md:text-base font-semibold text-slate-400 mb-5">
              {movie.release_year && <span>{movie.release_year}</span>}
              {movie.release_year && movie.average_score ? <span className="text-slate-600">·</span> : null}
              {movie.average_score ? (
                <span className="inline-flex items-center gap-1.5 text-amber-400 font-bold">
                  <Star size={16} className="fill-current" />
                  {movie.average_score.toFixed(1)}
                  <span className="text-slate-500 font-medium text-sm">/ 10</span>
                </span>
              ) : null}
            </div>

            {movie.overview && (
              <p className="text-slate-300/90 text-sm md:text-base leading-relaxed">
                {movie.overview}
              </p>
            )}
          </div>
        </div>

        {/* Clean Family Ratings Section (borderless hairline list) */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="text-lg font-bold text-white tracking-tight">
              {t('movie_detail.family_ratings')}
            </h2>
            {unratedPeople.length > 0 && (
              <button
                type="button"
                onClick={() => setIsAddingScore(true)}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white bg-red-600 hover:bg-red-500 px-4 py-2 rounded-full transition-colors active:scale-95"
              >
                <Plus size={15} strokeWidth={2.5} />
                {t('movie_detail.add_rating')}
              </button>
            )}
          </div>

          {!movie.scoreList || movie.scoreList.length === 0 ? (
            <div className="py-12 text-center bg-white/[0.03] rounded-2xl text-slate-500 text-sm">
              {t('movie_detail.no_ratings')}
            </div>
          ) : (
            <div className="bg-white/[0.03] rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
              {movie.scoreList.map((score, index) => {
                const personIdx = people.findIndex((p) => p.id === score.person_id);
                const personObj =
                  personIdx >= 0
                    ? people[personIdx]
                    : score.people
                    ? { id: score.person_id, color: score.people.color }
                    : undefined;
                const memberColor = getPersonColor(personObj, personIdx >= 0 ? personIdx : index);

                return (
                  <div
                    key={score.id}
                    className="flex items-start gap-3.5 px-4 sm:px-5 py-4"
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 mt-1.5"
                      style={{ backgroundColor: memberColor }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white text-sm sm:text-[15px] leading-tight">
                        {score.people?.name}
                      </p>
                      {score.comment && (
                        <p className="text-slate-400 text-sm mt-1 leading-relaxed">
                          “{score.comment}”
                        </p>
                      )}
                    </div>
                    <div className={`inline-flex items-center gap-1 font-bold text-base shrink-0 ${scoreColor(score.score)}`}>
                      <Star size={14} className="fill-current" />
                      {score.score.toFixed(1)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Quiet Delete Action */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setShowDeleteModal(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-red-400 transition-colors px-4 py-2 rounded-full"
          >
            <Trash2 size={15} />
            {t('movie_detail.delete_movie')}
          </button>
        </div>
      </div>

      {/* Add Score Modal */}
      <Modal
        isOpen={isAddingScore}
        onClose={() => {
          setIsAddingScore(false);
          setSelectedPersonId('');
          setNewScore('');
          setNewComment('');
        }}
        maxWidth="sm"
        disableClose={isSaving}
        title={t('movie_detail.add_rating')}
      >
        <div className="px-5 pb-5 pt-3 space-y-4">
          {error && (
            <div className="flex items-center gap-2 text-red-400 text-xs font-medium bg-red-500/10 px-3.5 py-2.5 rounded-xl">
              <AlertCircle size={14} className="shrink-0" /> {error}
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
              {unratedPeople.map((p) => (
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
            onClick={handleAddScoreClick}
            disabled={isSaving || !selectedPersonId || !newScore}
            className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-500 text-white py-3 rounded-full font-bold transition-colors active:scale-[0.98] disabled:opacity-40 text-sm"
          >
            {isSaving && <Loader2 size={15} className="animate-spin" />}
            {t('movie_detail.submit')}
          </button>
        </div>
      </Modal>

      {/* Delete confirm modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        maxWidth="sm"
        disableClose={isDeleting}
        ariaLabel={t('movie_detail.confirm_delete')}
      >
        <div className="p-6 text-center">
          <h2 className="text-lg font-bold text-white mb-2">{t('movie_detail.confirm_delete')}</h2>
          <p className="text-slate-400 text-sm leading-relaxed mb-6">{t('movie_detail.confirm_delete_movie')}</p>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              disabled={isDeleting}
              className="flex-1 py-2.5 bg-white/[0.08] hover:bg-white/[0.14] text-white rounded-full font-semibold transition-colors disabled:opacity-50 text-sm"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleDeleteMovie}
              disabled={isDeleting}
              className="flex-1 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-full font-semibold transition-colors disabled:opacity-50 text-sm flex items-center justify-center gap-1.5"
            >
              {isDeleting && <Loader2 size={14} className="animate-spin" />}
              {t('common.delete')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Score confirm modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        maxWidth="sm"
        disableClose={isSaving}
        ariaLabel={t('movie_detail.confirm_score_title')}
      >
        <div className="p-6 text-center">
          <h2 className="text-lg font-bold text-white mb-1.5">{t('movie_detail.confirm_score_title')}</h2>
          <p className="text-slate-400 text-sm mb-6">
            {people.find((p) => String(p.id) === selectedPersonId)?.name} —{' '}
            <span className="text-amber-400 font-bold">{newScore}/10</span>
          </p>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              disabled={isSaving}
              className="flex-1 py-2.5 bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold text-sm rounded-full transition-colors disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={executeAddScore}
              disabled={isSaving}
              className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-full transition-colors disabled:opacity-50"
            >
              {t('movie_detail.confirm')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
