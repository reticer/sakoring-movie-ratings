import webpush from 'web-push';

function getBangkokTomorrowDate() {
  const now = new Date();
  const bkkNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
  bkkNow.setDate(bkkNow.getDate() + 1);
  const y = bkkNow.getFullYear();
  const m = String(bkkNow.getMonth() + 1).padStart(2, '0');
  const d = String(bkkNow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildPayload(movies, language) {
  if (movies.length === 1) {
    const movie = movies[0];
    return {
      title: language === 'en' ? `Out Tomorrow · ${movie.title}` : `พรุ่งนี้เข้าฉาย · ${movie.title}`,
      body:
        language === 'en'
          ? `${movie.release_date} · On your watchlist`
          : `${movie.release_date} · อยู่ในรายการอยากดู`,
      tag: `watchlist-1d-${movie.tmdb_id}-${movie.release_date}`,
      url: '/watchlist',
      icon: movie.poster_url || '/finalmovie.png',
    };
  }

  const names = movies.slice(0, 3).map((m) => m.title);
  const extra = movies.length > 3 ? ` +${movies.length - 3}` : '';
  return {
    title:
      language === 'en'
        ? `${movies.length} Movies Out Tomorrow`
        : `พรุ่งนี้เข้าฉาย ${movies.length} เรื่อง`,
    body: `${names.join(', ')}${extra}`,
    tag: `watchlist-1d-batch-${movies[0].release_date}`,
    url: '/watchlist',
    icon: '/finalmovie.png',
  };
}

export default async function handler(req, res) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
  const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:admin@sakoring.app';

  if (!supabaseUrl || !supabaseKey || !vapidPublicKey || !vapidPrivateKey) {
    return res.status(500).json({ error: 'Missing required Supabase or VAPID env vars' });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const tomorrowStr = getBangkokTomorrowDate();
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  try {
    // 1. Fetch watchlist movies releasing tomorrow
    const watchlistRes = await fetch(
      `${supabaseUrl}/rest/v1/watchlist?release_date=eq.${tomorrowStr}&select=tmdb_id,title,release_date,poster_url`,
      { headers }
    );
    if (!watchlistRes.ok) {
      throw new Error(`Watchlist fetch failed: ${watchlistRes.status}`);
    }
    const movies = await watchlistRes.json();

    if (!Array.isArray(movies) || movies.length === 0) {
      return res.status(200).json({ ok: true, date: tomorrowStr, sent: 0, movies: 0 });
    }

    // 2. Fetch active push subscriptions opted into 1-day-before watchlist alerts
    const subsRes = await fetch(
      `${supabaseUrl}/rest/v1/push_subscriptions?enabled=eq.true&watchlist_1d_before=eq.true&select=*`,
      { headers }
    );
    if (!subsRes.ok) {
      throw new Error(`Subscriptions fetch failed: ${subsRes.status}`);
    }
    const subs = await subsRes.json();

    let sent = 0;
    let removed = 0;

    for (const sub of subs) {
      const payload = JSON.stringify(buildPayload(movies, sub.language || 'th'));
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        );
        sent += 1;
      } catch (err) {
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${sub.id}`, {
            method: 'DELETE',
            headers,
          });
          removed += 1;
        }
      }
    }

    return res.status(200).json({ ok: true, date: tomorrowStr, movies: movies.length, sent, removed });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
