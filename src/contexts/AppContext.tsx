import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { dbService } from '../services/dbService';
import { notificationService } from '../services/notificationService';
import type { Movie, Person, WatchlistItem, WatchLog } from '../types';

interface AppState {
  currentPath: string;
  activeMovieId: number | null;
  movies: Movie[];
  people: Person[];
  peopleCount: number;
  watchlist: WatchlistItem[];
  watchLogs: WatchLog[];
  loading: boolean;
  needsMigration: boolean;
  pendingAddMovieOpen: boolean;
}

interface NavigateOptions {
  id?: number;
  openAddModal?: boolean;
}

interface AppContextType extends AppState {
  navigate: (path: string, options?: NavigateOptions) => void;
  clearPendingAddMovieOpen: () => void;
  refreshData: () => Promise<void>;
  refreshWatchlist: () => Promise<void>;
  refreshWatchLogs: () => Promise<void>;
  refreshPeople: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>({
    currentPath: '/',
    activeMovieId: null,
    movies: [],
    people: [],
    peopleCount: 0,
    watchlist: [],
    watchLogs: [],
    loading: true,
    needsMigration: false,
    pendingAddMovieOpen: false,
  });

  const refreshData = useCallback(async () => {
    try {
      setState((prev) => ({ ...prev, loading: true }));
      const [moviesData, peopleData, watchlistRes, watchLogsRes] = await Promise.all([
        dbService.getMoviesWithScores(),
        dbService.getPeople(),
        dbService.getWatchlist().catch(() => ({ data: [] as WatchlistItem[], missingTable: true })),
        dbService.getWatchLogs().catch(() => ({ data: [] as WatchLog[], missingTable: true })),
      ]);

      setState((prev) => ({
        ...prev,
        movies: moviesData || [],
        people: peopleData || [],
        peopleCount: (peopleData || []).length,
        watchlist: watchlistRes.data || [],
        watchLogs: watchLogsRes.data || [],
        needsMigration: watchlistRes.missingTable || watchLogsRes.missingTable,
        loading: false,
      }));
    } catch (error) {
      console.error('Failed to fetch app data:', error);
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  const refreshWatchlist = useCallback(async () => {
    try {
      const res = await dbService.getWatchlist();
      setState((prev) => ({
        ...prev,
        watchlist: res.data,
        needsMigration: prev.needsMigration || res.missingTable,
      }));
    } catch (error) {
      console.error('Failed to refresh watchlist:', error);
    }
  }, []);

  const refreshWatchLogs = useCallback(async () => {
    try {
      const res = await dbService.getWatchLogs();
      setState((prev) => ({
        ...prev,
        watchLogs: res.data,
        needsMigration: prev.needsMigration || res.missingTable,
      }));
    } catch (error) {
      console.error('Failed to refresh watch logs:', error);
    }
  }, []);

  const refreshPeople = useCallback(async () => {
    try {
      const peopleData = await dbService.getPeople();
      setState((prev) => ({
        ...prev,
        people: peopleData || [],
        peopleCount: (peopleData || []).length,
      }));
    } catch (error) {
      console.error('Failed to refresh people:', error);
    }
  }, []);

  useEffect(() => {
    refreshData();
    void notificationService.registerServiceWorker();
  }, [refreshData]);

  useEffect(() => {
    if (state.watchlist.length === 0) return;
    const savedLang = (localStorage.getItem('app_language') === 'en' ? 'en' : 'th') as 'th' | 'en';
    void notificationService.checkAndNotifyWatchlist(state.watchlist, savedLang);
  }, [state.watchlist]);

  const navigate = useCallback((path: string, options?: NavigateOptions) => {
    window.scrollTo(0, 0);
    setState((prev) => ({
      ...prev,
      currentPath: path,
      activeMovieId: options?.id ?? null,
      pendingAddMovieOpen: Boolean(options?.openAddModal),
    }));
  }, []);

  const clearPendingAddMovieOpen = useCallback(() => {
    setState((prev) => ({ ...prev, pendingAddMovieOpen: false }));
  }, []);

  return (
    <AppContext.Provider
      value={{
        ...state,
        navigate,
        clearPendingAddMovieOpen,
        refreshData,
        refreshWatchlist,
        refreshWatchLogs,
        refreshPeople,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
