import React, { useState } from 'react';
import {
  ChevronRight,
  Check,
  Loader2,
  Globe,
  Users,
  History,
  Film,
  Heart,
  Star,
  Calendar,
  Trash2,
  Bell,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { dbService } from '../services/dbService';
import {
  notificationService,
  type NotificationPreferences,
  type NotificationStatus,
} from '../services/notificationService';
import { useLanguage } from '../contexts/LanguageContext';
import { useApp } from '../contexts/AppContext';
import { FamilyMembersModal } from '../components/ui/FamilyMembersModal';
import { Modal } from '../components/ui/Modal';
import type { ActivityLog } from '../types';
import { formatDisplayDate, isoToLocalDateString } from '../utils/date';
import { isNewYear2026EventActive, NY2026_OPEN_EVENT } from '../utils/wrapped2026';

const ACTION_META: Record<string, { labelTh: string; labelEn: string; iconColor: string; icon: typeof Film }> = {
  add_movie: { labelTh: 'เพิ่มหนังเข้าคลัง', labelEn: 'Added Movie', iconColor: 'text-red-400', icon: Film },
  add_score: { labelTh: 'ให้คะแนนหนัง', labelEn: 'Rated Movie', iconColor: 'text-amber-400', icon: Star },
  add_watchlist: { labelTh: 'เพิ่มอยากดู', labelEn: 'Added Watchlist', iconColor: 'text-rose-400', icon: Heart },
  remove_watchlist: { labelTh: 'นำออกจากอยากดู', labelEn: 'Removed Watchlist', iconColor: 'text-slate-500', icon: Heart },
  log_watch: { labelTh: 'บันทึกวันดูหนัง', labelEn: 'Logged Watch', iconColor: 'text-blue-400', icon: Calendar },
  delete_watch_log: { labelTh: 'ลบบันทึกวันดู', labelEn: 'Removed Watch Log', iconColor: 'text-slate-500', icon: Trash2 },
  delete_movie: { labelTh: 'ลบภาพยนตร์', labelEn: 'Deleted Movie', iconColor: 'text-red-400', icon: Trash2 },
  add_person: { labelTh: 'เพิ่มสมาชิก', labelEn: 'Added Member', iconColor: 'text-emerald-400', icon: Users },
};

const ToggleSwitch: React.FC<{
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, disabled = false, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 disabled:opacity-40 ${
      checked ? 'bg-red-600' : 'bg-white/15'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const Settings: React.FC = () => {
  const { t, language, setLanguage } = useLanguage();
  const { peopleCount } = useApp();

  const [showLangModal, setShowLangModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showNotifModal, setShowNotifModal] = useState(false);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    notificationService.getPreferences()
  );
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() =>
    notificationService.getStatus()
  );
  const [updatingNotif, setUpdatingNotif] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [missingLogTable, setMissingLogTable] = useState(false);

  const openNotifModal = () => {
    setNotifPrefs(notificationService.getPreferences());
    setNotifStatus(notificationService.getStatus());
    setShowNotifModal(true);
  };

  const handleToggleMasterNotif = async (enable: boolean) => {
    setUpdatingNotif(true);
    try {
      const result = await notificationService.setMasterEnabled(enable, language);
      setNotifPrefs(result.prefs);
      setNotifStatus(notificationService.getStatus());
      if (!result.ok && result.reason === 'denied') {
        toast.error(t('settings.notif_denied_hint'));
      }
    } finally {
      setUpdatingNotif(false);
    }
  };

  const handleToggleWatchlist1d = async (enable: boolean) => {
    const next = await notificationService.setWatchlistOneDayEnabled(enable, language);
    setNotifPrefs(next);
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      const sent = await notificationService.sendTestNotification(language);
      if (sent) {
        toast.success(t('settings.notif_test_sent'));
      } else {
        toast.error(t('settings.notif_denied_hint'));
      }
    } finally {
      setSendingTest(false);
    }
  };

  const openActivityModal = async () => {
    setShowActivityModal(true);
    setLoadingLogs(true);
    try {
      const res = await dbService.getActivityLogs(100);
      setActivityLogs(res.data);
      setMissingLogTable(res.missingTable);
    } catch (err) {
      console.error('Failed to load activity logs:', err);
      setActivityLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  const getNotifHint = (): string | null => {
    if (notifStatus.platform === 'ios-needs-homescreen') return t('settings.notif_ios_hint');
    if (notifStatus.platform === 'insecure-context') return t('settings.notif_insecure_hint');
    if (notifStatus.platform === 'unsupported') return t('settings.notif_unsupported_hint');
    if (notifStatus.permission === 'denied') return t('settings.notif_denied_hint');
    return null;
  };

  const notifHint = getNotifHint();

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full pb-36">
      {/* Unified Header matching Movies, Watchlist & Calendar */}
      <header className="mb-6 md:mb-8">
        <h1 className="text-3xl md:text-5xl font-black text-slate-50 tracking-tight leading-tight">
          {t('settings.title')}
        </h1>
        <p className="text-sm md:text-base text-slate-400 font-medium mt-1">
          {t('settings.desc')}
        </p>
      </header>

      {/* Clean Borderless Settings List (Apple iOS / Linear Style) */}
      <div className="max-w-2xl space-y-6">
        <div className="bg-white/[0.03] rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
          {isNewYear2026EventActive() && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event(NY2026_OPEN_EVENT))}
              className="w-full flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors text-left group"
            >
              <Sparkles size={19} strokeWidth={1.8} className="text-amber-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm sm:text-[15px] font-semibold text-slate-100">
                  {language === 'th' ? 'Wrap 2026' : '2026 Wrapped'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {language === 'th' ? 'สรุปคะแนนหนังและสมาชิกประจำปี 2026' : '2026 movie highlights & family stats'}
                </p>
              </div>
              <ChevronRight size={17} className="text-slate-600 group-hover:text-slate-300 transition-colors shrink-0" />
            </button>
          )}

          {/* Notifications */}
          <button
            type="button"
            onClick={openNotifModal}
            className="w-full flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors text-left group"
          >
            <Bell size={19} strokeWidth={1.8} className="text-slate-400 group-hover:text-white transition-colors shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm sm:text-[15px] font-semibold text-slate-100">{t('settings.notifications')}</p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{t('settings.notifications_desc')}</p>
            </div>
            <span className="text-xs font-medium text-slate-400 shrink-0">
              {notifPrefs.enabled ? t('settings.notif_on') : t('settings.notif_off')}
            </span>
            <ChevronRight size={17} className="text-slate-600 group-hover:text-slate-300 transition-colors shrink-0" />
          </button>

          {/* Language */}
          <button
            type="button"
            onClick={() => setShowLangModal(true)}
            className="w-full flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors text-left group"
          >
            <Globe size={19} strokeWidth={1.8} className="text-slate-400 group-hover:text-white transition-colors shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm sm:text-[15px] font-semibold text-slate-100">{t('settings.language')}</p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{t('settings.language_desc')}</p>
            </div>
            <span className="text-xs font-medium text-slate-400 shrink-0">
              {language === 'th' ? 'ไทย' : 'EN'}
            </span>
            <ChevronRight size={17} className="text-slate-600 group-hover:text-slate-300 transition-colors shrink-0" />
          </button>

          {/* Family Members */}
          <button
            type="button"
            onClick={() => setShowFamilyModal(true)}
            className="w-full flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors text-left group"
          >
            <Users size={19} strokeWidth={1.8} className="text-slate-400 group-hover:text-white transition-colors shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm sm:text-[15px] font-semibold text-slate-100">{t('people.title')}</p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{t('people.desc')}</p>
            </div>
            <span className="text-xs font-medium text-slate-400 shrink-0">{peopleCount}</span>
            <ChevronRight size={17} className="text-slate-600 group-hover:text-slate-300 transition-colors shrink-0" />
          </button>

          {/* Activity Log */}
          <button
            type="button"
            onClick={openActivityModal}
            className="w-full flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors text-left group"
          >
            <History size={19} strokeWidth={1.8} className="text-slate-400 group-hover:text-white transition-colors shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm sm:text-[15px] font-semibold text-slate-100">{t('settings.activity_log')}</p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{t('settings.activity_log_desc')}</p>
            </div>
            <ChevronRight size={17} className="text-slate-600 group-hover:text-slate-300 transition-colors shrink-0" />
          </button>
        </div>

        <p className="text-[11px] font-medium text-slate-600 tracking-widest px-1 text-center">
          SAKORING V3.0.0
        </p>
      </div>

      {/* Notifications Modal */}
      <Modal
        isOpen={showNotifModal}
        onClose={() => setShowNotifModal(false)}
        maxWidth="md"
        title={t('settings.notifications')}
      >
        <div className="px-5 pb-5 pt-2 space-y-4">
          <div className="divide-y divide-white/[0.06]">
            {/* Master Switch */}
            <div className="flex items-center justify-between gap-4 py-3.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{t('settings.notif_master')}</p>
                <p className="text-xs text-slate-400 mt-0.5">{t('settings.notif_master_desc')}</p>
              </div>
              <ToggleSwitch
                checked={notifPrefs.enabled}
                disabled={updatingNotif}
                onChange={handleToggleMasterNotif}
                ariaLabel={t('settings.notif_master')}
              />
            </div>

            {/* Sub-Switch */}
            {notifPrefs.enabled && (
              <div className="flex items-center justify-between gap-4 py-3.5 pl-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100">{t('settings.notif_watchlist_1d')}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{t('settings.notif_watchlist_1d_desc')}</p>
                </div>
                <ToggleSwitch
                  checked={notifPrefs.watchlistOneDay}
                  onChange={handleToggleWatchlist1d}
                  ariaLabel={t('settings.notif_watchlist_1d')}
                />
              </div>
            )}
          </div>

          {notifHint && (
            <p className="text-xs text-amber-300/90 bg-amber-500/10 rounded-xl px-3.5 py-2.5 leading-relaxed">
              {notifHint}
            </p>
          )}

          {notifPrefs.enabled && notifStatus.permission === 'granted' && (
            <button
              type="button"
              onClick={handleSendTest}
              disabled={sendingTest}
              className="w-full py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 text-xs font-semibold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {sendingTest && <Loader2 size={13} className="animate-spin" />}
              {t('settings.notif_test')}
            </button>
          )}
        </div>
      </Modal>

      {/* Language Modal */}
      <Modal
        isOpen={showLangModal}
        onClose={() => setShowLangModal(false)}
        maxWidth="sm"
        title={t('settings.language')}
      >
        <div className="px-5 pb-5 pt-2 divide-y divide-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              setLanguage('th');
              setShowLangModal(false);
            }}
            className="w-full flex items-center justify-between py-3.5 text-left text-sm font-semibold transition-colors"
          >
            <span className={language === 'th' ? 'text-white' : 'text-slate-400 hover:text-slate-200'}>
              ภาษาไทย (TH)
            </span>
            {language === 'th' && <Check size={16} className="text-red-500" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setLanguage('en');
              setShowLangModal(false);
            }}
            className="w-full flex items-center justify-between py-3.5 text-left text-sm font-semibold transition-colors"
          >
            <span className={language === 'en' ? 'text-white' : 'text-slate-400 hover:text-slate-200'}>
              English (EN)
            </span>
            {language === 'en' && <Check size={16} className="text-red-500" />}
          </button>
        </div>
      </Modal>

      {/* Activity Log Modal (Clean hairline timeline — zero boxed cards) */}
      <Modal
        isOpen={showActivityModal}
        onClose={() => setShowActivityModal(false)}
        maxWidth="xl"
        title={t('settings.activity_log')}
        subtitle={t('settings.activity_log_desc')}
      >
        <div className="px-5 pb-5 pt-2 overflow-y-auto flex-1 max-h-[65vh]">
          {loadingLogs ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="animate-spin text-slate-500" size={24} />
            </div>
          ) : missingLogTable ? (
            <p className="py-4 px-3.5 rounded-xl bg-amber-500/10 text-amber-300 text-xs leading-relaxed">
              {t('calendar.migration_notice')}
            </p>
          ) : activityLogs.length === 0 ? (
            <p className="py-12 text-center text-slate-500 text-sm">
              {t('settings.activity_empty')}
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {activityLogs.map((log) => {
                const meta = ACTION_META[log.action] || {
                  labelTh: log.action,
                  labelEn: log.action,
                  iconColor: 'text-slate-400',
                  icon: History,
                };
                const Icon = meta.icon;
                const eventDate = log.event_date || isoToLocalDateString(log.created_at);
                return (
                  <div key={log.id} className="flex items-start gap-3.5 py-3.5">
                    <Icon size={16} strokeWidth={1.9} className={`mt-0.5 shrink-0 ${meta.iconColor}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-100 leading-snug">
                        {language === 'th' ? meta.labelTh : meta.labelEn}
                        {log.movie_title ? (
                          <span className="text-white font-semibold"> — {log.movie_title}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatDisplayDate(eventDate, language, { short: true })} ·{' '}
                        {new Date(log.created_at).toLocaleTimeString(language === 'th' ? 'th-TH' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Family Members Modal */}
      <FamilyMembersModal isOpen={showFamilyModal} onClose={() => setShowFamilyModal(false)} />
    </div>
  );
};
