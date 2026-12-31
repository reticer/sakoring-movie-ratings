import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  ImageOff,
  Star,
  Check,
  ChevronLeft,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../../contexts/AppContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { dbService } from '../../services/dbService';
import type { Movie } from '../../types';
import { formatDisplayDate } from '../../utils/date';
import { getPersonColor } from '../../utils/colors';
import { Modal } from '../ui/Modal';

interface LogWatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  dateStr: string;
  onSaved?: () => void;
}

export const LogWatchModal: React.FC<LogWatchModalProps> = ({
  isOpen,
  onClose,
  dateStr,
  onSaved,
}) => {
  const { t, language } = useLanguage();
  const { movies, people, refreshData } = useApp();

  const [step, setStep] = useState<1 | 2>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [selectedPersonIds, setSelectedPersonIds] = useState<Set<number>>(new Set());
  const [newScores, setNewScores] = useState<Record<number, string>>({});
  const [newComments, setNewComments] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSearchQuery('');
      setSelectedMovie(null);
      setSelectedPersonIds(new Set());
      setNewScores({});
      setNewComments({});
      setError('');
      setSaving(false);
    }
  }, [isOpen, dateStr]);

  const filteredMovies = useMemo(() => {
    if (!searchQuery.trim()) return movies;
    const lower = searchQuery.toLowerCase();
    return movies.filter(
      (m) =>
        m.title.toLowerCase().includes(lower) ||
        (m.original_title && m.original_title.toLowerCase().includes(lower))
    );
  }, [movies, searchQuery]);

  const existingScoreMap = useMemo(() => {
    const map = new Map<number, number>();
    if (!selectedMovie?.scoreList) return map;
    for (const s of selectedMovie.scoreList) {
      if (typeof s.person_id === 'number') {
        map.set(s.person_id, s.score);
      }
    }
    return map;
  }, [selectedMovie]);

  const togglePerson = (personId: number) => {
    setSelectedPersonIds((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) {
        next.delete(personId);
      } else {
        next.add(personId);
      }
      return next;
    });
    setError('');
  };

  const handleSave = async () => {
    if (!selectedMovie) return;
    if (selectedPersonIds.size === 0) {
      setError(language === 'th' ? 'กรุณาเลือกสมาชิกอย่างน้อย 1 คน' : 'Please select at least 1 member');
      return;
    }

    const toScore: { person_id: number; score: number; comment?: string }[] = [];
    const alreadyRatedIds: number[] = [];

    for (const personId of selectedPersonIds) {
      if (existingScoreMap.has(personId)) {
        alreadyRatedIds.push(personId);
      } else {
        const val = newScores[personId];
        if (!val) {
          const person = people.find((p) => p.id === personId);
          setError(
            language === 'th'
              ? `กรุณากรอกคะแนนของ ${person?.name || 'สมาชิก'} ก่อนบันทึก`
              : `Please enter a score for ${person?.name || 'member'}`
          );
          return;
        }
        toScore.push({
          person_id: personId,
          score: parseFloat(val),
          comment: newComments[personId]?.trim() || undefined,
        });
      }
    }

    setSaving(true);
    setError('');

    try {
      for (const s of toScore) {
        await dbService.addScore(
          {
            movie_id: selectedMovie.id,
            person_id: s.person_id,
            score: s.score,
            comment: s.comment,
          },
          dateStr,
          selectedMovie.title
        );
      }

      if (toScore.length > 0) {
        const existingValues = Array.from(existingScoreMap.values());
        const newValues = toScore.map((s) => s.score);
        const all = [...existingValues, ...newValues];
        const avg = parseFloat((all.reduce((a, b) => a + b, 0) / all.length).toFixed(2));
        await dbService.updateMovieDetails(selectedMovie.id, { average_score: avg });
      }

      if (alreadyRatedIds.length > 0) {
        await dbService.addWatchLogs(
          alreadyRatedIds.map((person_id) => ({
            movie_id: selectedMovie.id,
            person_id,
            watched_date: dateStr,
            is_initial: false,
          })),
          selectedMovie.title
        );
      }

      await refreshData();
      toast.success(t('calendar.log_saved_toast'));
      onSaved?.();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('error.generic');
      setError(msg);
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      disableClose={saving}
      title={t('calendar.log_modal_title')}
      subtitle={formatDisplayDate(dateStr, language, { includeWeekday: true })}
    >
      <div className="px-5 pb-5 pt-3 overflow-y-auto flex-1 space-y-4">
        {error && (
          <div className="bg-red-500/10 text-red-400 px-3.5 py-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Minimal Hairline Library List */}
        {step === 1 && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input
                type="text"
                autoFocus
                placeholder={t('movies.search_placeholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/[0.06] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-white/20 font-medium"
              />
            </div>

            {filteredMovies.length === 0 ? (
              <p className="py-10 text-center text-slate-500 text-sm">
                {t('movies.no_results')}
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-[55vh] overflow-y-auto">
                {filteredMovies.map((movie) => (
                  <button
                    key={movie.id}
                    type="button"
                    onClick={() => {
                      setSelectedMovie(movie);
                      setStep(2);
                      setError('');
                    }}
                    className="w-full flex items-center gap-3.5 py-2.5 text-left hover:bg-white/[0.04] px-1 rounded-lg transition-colors"
                  >
                    <div className="w-10 aspect-[2/3] rounded-md overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                      {movie.poster_url ? (
                        <img src={movie.poster_url} alt={movie.title} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <ImageOff size={14} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white text-sm truncate">{movie.title}</p>
                      <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                        {movie.release_year && <span>{movie.release_year}</span>}
                        {movie.average_score ? (
                          <span className="inline-flex items-center gap-0.5 text-amber-400 font-medium">
                            <Star size={11} className="fill-current" />
                            {movie.average_score.toFixed(1)}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Flat Member Rows with Option A Inline Score */}
        {step === 2 && selectedMovie && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setError('');
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
            >
              <ChevronLeft size={15} />
              {t('calendar.log_select_movie')}
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-white/[0.06]">
              <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                {selectedMovie.poster_url ? (
                  <img src={selectedMovie.poster_url} alt={selectedMovie.title} className="w-full h-full object-cover" />
                ) : (
                  <ImageOff size={14} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-white text-sm sm:text-base line-clamp-2">{selectedMovie.title}</h3>
                {selectedMovie.average_score ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 mt-0.5">
                    <Star size={11} className="fill-current" />
                    {selectedMovie.average_score.toFixed(1)}
                  </span>
                ) : null}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-400 mb-1">{t('calendar.log_select_people')}</p>
              <div className="divide-y divide-white/[0.06]">
                {people.map((person, index) => {
                  const color = getPersonColor(person, index);
                  const isSelected = selectedPersonIds.has(person.id);
                  const existingScore = existingScoreMap.get(person.id);
                  const hasRated = existingScore !== undefined;

                  return (
                    <div key={person.id} className="py-3">
                      <button
                        type="button"
                        onClick={() => togglePerson(person.id)}
                        className="w-full flex items-center gap-3 text-left"
                      >
                        <div
                          className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors"
                          style={{
                            backgroundColor: isSelected ? color : 'transparent',
                            border: `2px solid ${color}`,
                          }}
                        >
                          {isSelected && <Check size={13} className="text-white" strokeWidth={3} />}
                        </div>
                        <span className="font-medium text-sm text-white flex-1 truncate">{person.name}</span>
                        {hasRated ? (
                          <span className="text-xs font-medium text-slate-400 inline-flex items-center gap-1 shrink-0">
                            <Star size={10} className="fill-amber-400 text-amber-400" />
                            {existingScore.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-xs text-amber-400/90 shrink-0">
                            {language === 'th' ? 'ให้คะแนน' : 'Rate'}
                          </span>
                        )}
                      </button>

                      {isSelected && !hasRated && (
                        <div className="mt-2.5 pl-9 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs text-slate-400">{t('calendar.log_need_score')}</span>
                            <select
                              value={newScores[person.id] || ''}
                              onChange={(e) =>
                                setNewScores((prev) => ({ ...prev, [person.id]: e.target.value }))
                              }
                              className="bg-white/[0.08] text-white rounded-lg px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-white/25 cursor-pointer shrink-0"
                            >
                              <option value="" className="bg-slate-900">{t('add_movie.rate_placeholder')}</option>
                              {Array.from({ length: 20 }, (_, i) => 10.0 - i * 0.5).map((s) => (
                                <option key={s} value={s} className="bg-slate-900">
                                  {s.toFixed(1)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            placeholder={t('add_movie.comment_placeholder')}
                            value={newComments[person.id] || ''}
                            onChange={(e) =>
                              setNewComments((prev) => ({ ...prev, [person.id]: e.target.value }))
                            }
                            className="w-full bg-white/[0.06] rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-white/20"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-5 py-2.5 bg-white/[0.08] hover:bg-white/[0.12] text-white font-semibold text-sm rounded-full transition-colors disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || selectedPersonIds.size === 0}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-semibold text-sm rounded-full transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                {t('calendar.log_save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
