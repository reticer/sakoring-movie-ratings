import React from 'react';
import { Home, Film, Heart, Calendar, Settings as SettingsIcon, Sparkles } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useApp } from '../../contexts/AppContext';
import { isNewYear2026EventActive, NY2026_OPEN_EVENT } from '../../utils/wrapped2026';

export const Sidebar: React.FC = () => {
  const { t } = useLanguage();
  const { currentPath, navigate, watchlist } = useApp();

  const navItems = [
    { to: '/', icon: Home, label: t('nav.home') },
    { to: '/movies', icon: Film, label: t('nav.movies') },
    { to: '/watchlist', icon: Heart, label: t('nav.watchlist'), badge: watchlist.length },
    { to: '/calendar', icon: Calendar, label: t('nav.calendar') },
    { to: '/settings', icon: SettingsIcon, label: t('nav.settings') },
  ];

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 h-screen fixed left-0 top-0 bg-slate-900 border-r border-white/[0.06] z-50">
        <div className="px-7 pt-8 pb-10">
          <h1 className="text-2xl font-black tracking-[0.06em] text-red-600 uppercase flex items-center gap-2.5">
            <img
              src="/webicon.png?v=2"
              alt="SAKORING"
              className="w-8 h-8 shrink-0 object-contain"
            />
            SAKORING
          </h1>
        </div>

        <nav className="flex-1 px-4 space-y-1.5">
          {navItems.map((item) => {
            const isActive = currentPath === item.to || (currentPath === '/movies/detail' && item.to === '/movies');
            return (
              <button
                key={item.to}
                onClick={() => navigate(item.to)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-colors font-bold tracking-wide ${
                  isActive
                    ? 'text-slate-50 bg-white/[0.07]'
                    : 'text-slate-400 hover:text-slate-50 hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-3.5">
                  <item.icon size={21} className={isActive ? 'text-red-600' : ''} />
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/[0.08] text-slate-300">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {isNewYear2026EventActive() && (
          <div className="px-4 pb-6 pt-3 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event(NY2026_OPEN_EVENT))}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-amber-400/10 hover:bg-amber-400/15 text-amber-400 text-sm font-bold transition-colors"
            >
              <Sparkles size={16} className="shrink-0" />
              <span>2026 Wrapped</span>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-white/[0.06] z-[9999] pb-safe shadow-[0_-10px_30px_rgba(0,0,0,0.5)]">
        <div className="flex justify-around items-center h-[88px]">
          {navItems.map((item) => {
            const isActive = currentPath === item.to || (currentPath === '/movies/detail' && item.to === '/movies');
            return (
              <button
                key={item.to}
                onClick={() => navigate(item.to)}
                style={{ touchAction: 'manipulation' }}
                className={`relative flex flex-col items-center justify-center w-full h-full space-y-1.5 transition-colors ${
                  isActive ? 'text-slate-50' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <div className={`relative p-2 rounded-2xl transition-colors ${isActive ? 'bg-red-600/15 text-red-500' : ''}`}>
                  <item.icon size={24} />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
