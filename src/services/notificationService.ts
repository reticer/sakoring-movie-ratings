import { supabase } from '../api/supabaseClient';
import type { WatchlistItem } from '../types';
import { daysUntil, formatDisplayDate, getLocalDateString } from '../utils/date';

const PREFS_STORAGE_KEY = 'sakoring_notification_prefs';
const NOTIFIED_PREFIX = 'sakoring_notified_1d_';

export interface NotificationPreferences {
  enabled: boolean; // Master toggle
  watchlistOneDay: boolean; // Sub-toggle: 1 day before watchlist movie releases
}

export type NotificationPlatformState =
  | 'supported'
  | 'ios-needs-homescreen'
  | 'insecure-context'
  | 'unsupported';

export interface NotificationStatus {
  platform: NotificationPlatformState;
  permission: NotificationPermission | 'unsupported';
  hasVapidKey: boolean;
}

const DEFAULT_PREFS: NotificationPreferences = {
  enabled: false,
  watchlistOneDay: true,
};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

export function getVapidPublicKey(): string | null {
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!key || typeof key !== 'string' || !key.trim()) return null;
  return key.trim();
}

export function getNotificationPreferences(): NotificationPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      enabled: Boolean(parsed.enabled),
      watchlistOneDay: parsed.watchlistOneDay !== undefined ? Boolean(parsed.watchlistOneDay) : true,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotificationPreferences(prefs: NotificationPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function getNotificationStatus(): NotificationStatus {
  const hasVapidKey = Boolean(getVapidPublicKey());
  if (typeof window === 'undefined') {
    return { platform: 'unsupported', permission: 'unsupported', hasVapidKey };
  }

  // On iOS Safari browser tab (not installed to Home Screen), Web Push / Notifications are unavailable
  if (isIosDevice() && !isStandalonePwa()) {
    return { platform: 'ios-needs-homescreen', permission: 'unsupported', hasVapidKey };
  }

  // Browsers block Notification & Service Worker APIs on plain HTTP LAN IPs (localhost & HTTPS are secure)
  if (!window.isSecureContext) {
    return { platform: 'insecure-context', permission: 'unsupported', hasVapidKey };
  }

  if (!('Notification' in window)) {
    return { platform: 'unsupported', permission: 'unsupported', hasVapidKey };
  }

  return {
    platform: 'supported',
    permission: Notification.permission,
    hasVapidKey,
  };
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) {
    return null;
  }
  try {
    await navigator.serviceWorker.register('/sw.js');
    return await navigator.serviceWorker.ready;
  } catch (err) {
    console.warn('Service Worker registration failed:', err);
    return null;
  }
}

/**
 * Pure helper: returns watchlist items releasing strictly tomorrow (daysUntil === 1).
 */
export function getMoviesReleasingTomorrow(
  watchlist: WatchlistItem[],
  todayStr: string = getLocalDateString()
): WatchlistItem[] {
  return watchlist.filter((item) => {
    if (!item.release_date) return false;
    return daysUntil(item.release_date, todayStr) === 1;
  });
}

/**
 * Pure helper: formats a concise, scannable notification title + body.
 */
export function buildWatchlistReminderContent(
  movies: WatchlistItem[],
  language: 'th' | 'en'
): { title: string; body: string; tag: string; url: string; icon?: string } | null {
  if (movies.length === 0) return null;

  if (movies.length === 1) {
    const m = movies[0];
    const dateLabel = m.release_date
      ? formatDisplayDate(m.release_date, language, { short: true })
      : '';
    return {
      title: language === 'th' ? `พรุ่งนี้เข้าฉาย · ${m.title}` : `Out Tomorrow · ${m.title}`,
      body:
        language === 'th'
          ? `${dateLabel} · อยู่ในรายการอยากดู`
          : `${dateLabel} · On your watchlist`,
      tag: `watchlist-1d-${m.tmdb_id}-${m.release_date || 'soon'}`,
      url: '/watchlist',
      icon: m.poster_url || '/finalmovie.png',
    };
  }

  const names = movies.slice(0, 3).map((m) => m.title);
  const extra = movies.length > 3 ? (language === 'th' ? ` +${movies.length - 3}` : ` +${movies.length - 3}`) : '';
  return {
    title:
      language === 'th'
        ? `พรุ่งนี้เข้าฉาย ${movies.length} เรื่อง`
        : `${movies.length} Movies Out Tomorrow`,
    body: `${names.join(', ')}${extra}`,
    tag: `watchlist-1d-batch-${movies[0].release_date || 'soon'}`,
    url: '/watchlist',
    icon: '/finalmovie.png',
  };
}

async function showOsNotification(payload: {
  title: string;
  body: string;
  tag: string;
  url?: string;
  icon?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body: payload.body,
    icon: payload.icon || '/finalmovie.png',
    badge: '/webicon.png',
    tag: payload.tag,
    data: { url: payload.url || '/' },
  };

  try {
    const reg = await registerServiceWorker();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(payload.title, options);
      return true;
    }
  } catch (err) {
    console.warn('SW showNotification failed, falling back to Notification API:', err);
  }

  try {
    new Notification(payload.title, options);
    return true;
  } catch (err) {
    console.warn('Notification API fallback failed:', err);
    return false;
  }
}

async function syncPushSubscriptionToSupabase(
  prefs: NotificationPreferences,
  language: 'th' | 'en'
): Promise<void> {
  const vapidKey = getVapidPublicKey();
  if (!vapidKey) return;

  try {
    const reg = await registerServiceWorker();
    if (!reg || !('pushManager' in reg)) return;

    let subscription = await reg.pushManager.getSubscription();
    if (prefs.enabled && !subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    if (!subscription) return;

    const payload = {
      endpoint: subscription.endpoint,
      p256dh: arrayBufferToBase64(subscription.getKey('p256dh')),
      auth: arrayBufferToBase64(subscription.getKey('auth')),
      enabled: prefs.enabled,
      watchlist_1d_before: prefs.watchlistOneDay,
      language,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('push_subscriptions')
      .upsert([payload], { onConflict: 'endpoint' });

    if (error) {
      console.warn('Push subscription sync skipped:', error.message);
    }
  } catch (err) {
    console.warn('Failed to sync Web Push subscription:', err);
  }
}

export const notificationService = {
  getPreferences: getNotificationPreferences,
  getStatus: getNotificationStatus,
  registerServiceWorker,

  setMasterEnabled: async (
    enable: boolean,
    language: 'th' | 'en'
  ): Promise<{ ok: boolean; prefs: NotificationPreferences; reason?: string }> => {
    const current = getNotificationPreferences();

    if (!enable) {
      const next: NotificationPreferences = { ...current, enabled: false };
      saveNotificationPreferences(next);
      await syncPushSubscriptionToSupabase(next, language);
      return { ok: true, prefs: next };
    }

    const status = getNotificationStatus();
    if (status.platform !== 'supported') {
      return { ok: false, prefs: current, reason: status.platform };
    }

    let permission: NotificationPermission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      return { ok: false, prefs: { ...current, enabled: false }, reason: 'denied' };
    }

    // Turning master ON turns all sub-notifications ON
    const next: NotificationPreferences = {
      enabled: true,
      watchlistOneDay: true,
    };
    saveNotificationPreferences(next);
    await registerServiceWorker();
    await syncPushSubscriptionToSupabase(next, language);
    return { ok: true, prefs: next };
  },

  setWatchlistOneDayEnabled: async (
    enable: boolean,
    language: 'th' | 'en'
  ): Promise<NotificationPreferences> => {
    const current = getNotificationPreferences();
    const next: NotificationPreferences = { ...current, watchlistOneDay: enable };
    saveNotificationPreferences(next);
    await syncPushSubscriptionToSupabase(next, language);
    return next;
  },

  sendTestNotification: async (language: 'th' | 'en'): Promise<boolean> => {
    return showOsNotification({
      title: language === 'th' ? 'พรุ่งนี้เข้าฉาย · The Beekeeper 2' : 'Out Tomorrow · The Beekeeper 2',
      body: language === 'th' ? 'ตัวอย่างการแจ้งเตือน · อยู่ในรายการอยากดู' : 'Sample alert · On your watchlist',
      tag: 'sakoring-test-notification',
      url: '/watchlist',
      icon: '/finalmovie.png',
    });
  },

  checkAndNotifyWatchlist: async (
    watchlist: WatchlistItem[],
    language: 'th' | 'en',
    todayStr: string = getLocalDateString()
  ): Promise<boolean> => {
    const prefs = getNotificationPreferences();
    if (!prefs.enabled || !prefs.watchlistOneDay) return false;
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
      return false;
    }

    const releasingTomorrow = getMoviesReleasingTomorrow(watchlist, todayStr);
    const unnotified = releasingTomorrow.filter((m) => {
      try {
        return !localStorage.getItem(`${NOTIFIED_PREFIX}${m.tmdb_id}_${m.release_date}`);
      } catch {
        return true;
      }
    });

    const content = buildWatchlistReminderContent(unnotified, language);
    if (!content) return false;

    const shown = await showOsNotification(content);
    if (shown) {
      for (const m of unnotified) {
        try {
          localStorage.setItem(`${NOTIFIED_PREFIX}${m.tmdb_id}_${m.release_date}`, '1');
        } catch {
          // Ignore storage errors
        }
      }
    }
    return shown;
  },
};
