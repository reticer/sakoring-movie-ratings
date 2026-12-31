import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, Loader2, FilterX, Plus, SlidersHorizontal, Check } from 'lucide-react';
import { MovieCard } from '../components/ui/MovieCard';
import { Modal } from '../components/ui/Modal';
import { AddMovieModal } from '../components/ui/AddMovieModal';
import { useLanguage } from '../contexts/LanguageContext';
import { useApp } from '../contexts/AppContext';

export const Movies: React.FC = () => {
  const { t, language } = useLanguage();
  const { movies, loading, refreshData, pendingAddMovieOpen, clearPendingAddMovieOpen } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);

  const sortOptions = [
    { value: 'date_desc', label: t('movies.sort_date_desc') },
    { value: 'date_asc', label: t('movies.sort_date_asc') },
    { value: 'score_desc', label: t('movies.sort_score_desc') },
    { value: 'score_asc', label: t('movies.sort_score_asc') },
    { value: 'year_desc', label: t('movies.sort_year_desc') },
    { value: 'year_asc', label: t('movies.sort_year_asc') },
  ];

  useEffect(() => {
    if (pendingAddMovieOpen) {
      setShowAddModal(true);
      clearPendingAddMovieOpen();
    }
  }, [pendingAddMovieOpen, clearPendingAddMovieOpen]);

  // Infinite scroll
  const [visibleCount, setVisibleCount] = useState(20);
  const observer = useRef<IntersectionObserver | null>(null);

  const lastElementRef = (node: HTMLDivElement | null) => {
    if (loading) return;
    if (observer.current) observer.current.disconnect();

    observer.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => prev + 20);
        }
      },
      { rootMargin: '100px' }
    );

    if (node) observer.current.observe(node);
  };

  useEffect(() => {
    setVisibleCount(20);
  }, [searchQuery, sortBy]);

  const filteredMovies = useMemo(() => {
    let result = [...movies];
    if (searchQuery) {
      const lower = searchQuery.toLowerCase();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(lower) ||
          (m.original_title && m.original_title.toLowerCase().includes(lower))
      );
    }
    result.sort((a, b) => {
      if (sortBy === 'date_desc') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortBy === 'date_asc') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === 'score_desc') return (b.average_score || 0) - (a.average_score || 0);
      if (sortBy === 'score_asc') return (a.average_score || 0) - (b.average_score || 0);
      if (sortBy === 'year_desc') return (b.release_year || 0) - (a.release_year || 0);
      if (sortBy === 'year_asc') return (a.release_year || 0) - (b.release_year || 0);
      return 0;
    });
    return result;
  }, [movies, searchQuery, sortBy]);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full pb-36">
      <header className="mb-6 md:mb-8">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl md:text-5xl font-black text-slate-50 tracking-tight leading-tight">
              {t('movies.title')}
            </h1>
            <p className="text-sm md:text-base text-slate-400 font-medium mt-1">
              {t('dashboard.total_movies')}: {movies.length}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 md:px-5 md:py-3 bg-red-600 hover:bg-red-500 text-white font-bold text-sm rounded-full transition-colors active:scale-95 shrink-0"
          >
            <Plus size={16} strokeWidth={2.5} />
            {t('movies.add_btn')}
          </button>
        </div>

        <div className="mt-4 md:mt-5 flex gap-2 w-full md:w-auto items-center">
          {/* Search */}
          <div className="relative group flex-1 sm:w-64 sm:flex-none">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-red-500 transition-colors" size={18} />
            <input
              type="text"
              placeholder={t('movies.search_placeholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900/80 border border-slate-700/80 rounded-xl md:rounded-2xl pl-10 pr-4 py-2.5 md:py-3 text-sm md:text-base text-white focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-all shadow-inner font-medium placeholder:text-slate-500"
            />
          </div>

          {/* Filter icon button */}
          <button
            type="button"
            onClick={() => setShowFilterModal(true)}
            aria-label={language === 'th' ? 'ตัวกรองและเรียงลำดับ' : 'Filter & Sort'}
            title={language === 'th' ? 'ตัวกรองและเรียงลำดับ' : 'Filter & Sort'}
            className="relative w-11 h-11 md:w-12 md:h-12 flex items-center justify-center rounded-xl md:rounded-2xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white transition-all active:scale-95 shrink-0"
          >
            <SlidersHorizontal size={18} />
            {sortBy !== 'date_desc' && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500" />
            )}
          </button>
        </div>
      </header>

      {/* Movie Grid */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="animate-spin text-red-600" size={40} />
        </div>
      ) : filteredMovies.length === 0 ? (
        <div className="flex justify-center mt-20">
          <div className="bg-white/[0.03] rounded-3xl p-8 text-center max-w-md">
            <FilterX className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-white mb-2">{t('movies.no_results')}</h3>
            <button
              onClick={() => {
                setSearchQuery('');
                setSortBy('date_desc');
              }}
              className="mt-3 px-5 py-2.5 bg-white/[0.08] hover:bg-white/[0.14] text-white rounded-full font-semibold transition-colors text-sm"
            >
              {t('movies.clear_search')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-5">
          {filteredMovies.slice(0, visibleCount).map((movie, index) => (
            <div key={movie.id} className="relative animate-card" style={{ animationDelay: `${Math.min(index % 20, 10) * 50}ms` }}>
              <MovieCard movie={movie} onDelete={() => refreshData()} />
            </div>
          ))}
        </div>
      )}

      {/* Infinite Scroll Trigger */}
      {!loading && visibleCount < filteredMovies.length && (
        <div ref={lastElementRef} className="w-full py-12 flex justify-center">
          <Loader2 className="animate-spin text-slate-500" size={32} />
        </div>
      )}

      {/* Filter & Sort Modal */}
      <Modal
        isOpen={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        maxWidth="sm"
        title={language === 'th' ? 'เรียงลำดับ' : 'Sort By'}
      >
        <div className="px-5 pb-5 pt-2 divide-y divide-white/[0.06]">
          {sortOptions.map((opt) => {
            const active = sortBy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setSortBy(opt.value);
                  setShowFilterModal(false);
                }}
                className={`w-full flex items-center justify-between py-3.5 text-left text-sm font-semibold transition-colors ${
                  active ? 'text-red-500' : 'text-slate-200 hover:text-white'
                }`}
              >
                <span>{opt.label}</span>
                {active && <Check size={16} />}
              </button>
            );
          })}
        </div>
      </Modal>

      {/* Add Movie Modal */}
      <AddMovieModal isOpen={showAddModal} onClose={() => setShowAddModal(false)} />
    </div>
  );
};
