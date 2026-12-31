import type { Wrapped2026Stats } from './wrapped2026';

const WIDTH = 1080;
const HEIGHT = 1350;
const FONT_STACK = "'Plus Jakarta Sans', 'Prompt', system-ui, sans-serif";
const HAIRLINE = 'rgba(255, 255, 255, 0.08)';

function loadImageFromSrc(
  src: string,
  crossOrigin: string | null,
  timeoutMs: number
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    let settled = false;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };

    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };

    img.src = src;
  });
}

async function loadImageSafe(url: string, timeoutMs = 4500): Promise<HTMLImageElement | null> {
  if (!url) return null;

  const isExternal =
    /^https?:\/\//i.test(url) &&
    typeof window !== 'undefined' &&
    !url.startsWith(window.location.origin);

  if (isExternal) {
    // Fetch external posters as a CORS blob URL so cached non-CORS <img> responses never taint the canvas
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        mode: 'cors',
        cache: 'no-cache',
        signal: controller?.signal,
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      try {
        return await loadImageFromSrc(objectUrl, null, timeoutMs);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }

  return loadImageFromSrc(url, 'anonymous', timeoutMs);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawHairline(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();

  const imgRatio = img.naturalWidth / (img.naturalHeight || 1);
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function drawPosterFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  label: string
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = '#18181b';
  ctx.fill();
  ctx.fillStyle = '#71717a';
  ctx.font = `700 ${Math.round(w * 0.22)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((label || 'M').charAt(0).toUpperCase(), x + w / 2, y + h / 2);
  ctx.restore();
}

function drawBackdrop(ctx: CanvasRenderingContext2D) {
  // Pure obsidian matte canvas — zero neon glow blobs, zero outer border frame
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle festive golden stardust framing the outer margins
  const sparkles = [
    { x: 96, y: 184, s: 2.8, a: 0.48 },
    { x: 978, y: 168, s: 3.2, a: 0.52 },
    { x: 912, y: 250, s: 2.2, a: 0.32 },
    { x: 146, y: 288, s: 2.2, a: 0.3 },
    { x: 94, y: 1126, s: 2.8, a: 0.38 },
    { x: 964, y: 1142, s: 3.0, a: 0.42 },
    { x: 874, y: 1084, s: 1.8, a: 0.3 },
    { x: 184, y: 1072, s: 2.0, a: 0.26 },
  ];
  for (const sp of sparkles) {
    ctx.fillStyle = `rgba(251, 191, 36, ${sp.a})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBrandBar(ctx: CanvasRenderingContext2D, logoImg: HTMLImageElement | null) {
  const topY = 82;
  if (logoImg) {
    drawImageCover(ctx, logoImg, 84, topY, 46, 46, 11);
  } else {
    drawRoundedRect(ctx, 84, topY, 46, 46, 11);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fafafa';
  ctx.font = `800 28px ${FONT_STACK}`;
  ctx.fillText('SAKORING', 146, topY + 24);

  // Clean gold text — no pill container border
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText('2026 WRAPPED', WIDTH - 84, topY + 24);
}

function drawWatermarkFooter(ctx: CanvasRenderingContext2D) {
  drawHairline(ctx, 84, HEIGHT - 102, WIDTH - 84, HEIGHT - 102);

  ctx.fillStyle = '#71717a';
  ctx.font = `600 17px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SAKORING  ·  FAMILY MOVIE RATINGS  ·  2026', WIDTH / 2, HEIGHT - 66);
}

function drawSlide0Overview(
  ctx: CanvasRenderingContext2D,
  stats: Wrapped2026Stats,
  lang: 'th' | 'en'
) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText('HAPPY NEW YEAR 2027', WIDTH / 2, 236);

  // Crisp solid white editorial 2026 (zero gradient)
  ctx.fillStyle = '#fafafa';
  ctx.font = `800 218px ${FONT_STACK}`;
  ctx.fillText('2026', WIDTH / 2, 442);

  ctx.fillStyle = '#fafafa';
  ctx.font = `700 38px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th' ? 'สรุปความสุขจากหนังทั้งปีของบ้านเรา' : 'Our Family Year in Movies',
    WIDTH / 2,
    512
  );

  ctx.fillStyle = '#71717a';
  ctx.font = `500 23px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th'
      ? 'เฉพาะภาพยนตร์ที่เข้าฉายในปี 2026'
      : '2026 movie releases watched & rated together',
    WIDTH / 2,
    556
  );

  // Borderless hairline 2x2 metric grid
  const gx = 84;
  const gw = WIDTH - 168;
  const midX = WIDTH / 2;
  const gridTop = 626;
  const rowH = 196;

  drawHairline(ctx, gx, gridTop, gx + gw, gridTop);
  drawHairline(ctx, gx, gridTop + rowH, gx + gw, gridTop + rowH);
  drawHairline(ctx, gx, gridTop + rowH * 2, gx + gw, gridTop + rowH * 2);
  drawHairline(ctx, midX, gridTop, midX, gridTop + rowH * 2);

  const cells = [
    { x: gx + 20, y: gridTop, val: String(stats.totalMovies), lbl: lang === 'th' ? 'ภาพยนตร์ทั้งหมด' : 'Movies Watched', color: '#fafafa' },
    { x: midX + 44, y: gridTop, val: stats.familyAverage > 0 ? stats.familyAverage.toFixed(1) : '—', lbl: lang === 'th' ? 'คะแนนเฉลี่ยครอบครัว' : 'Family Average', color: '#fbbf24' },
    { x: gx + 20, y: gridTop + rowH, val: String(stats.totalRatings), lbl: lang === 'th' ? 'ครั้งที่ให้คะแนน' : 'Total Ratings', color: '#ef4444' },
    { x: midX + 44, y: gridTop + rowH, val: String(stats.activeMembersCount), lbl: lang === 'th' ? 'สมาชิกที่มีส่วนร่วม' : 'Active Members', color: '#fafafa' },
  ];

  ctx.textAlign = 'left';
  for (const c of cells) {
    ctx.fillStyle = c.color;
    ctx.font = `800 72px ${FONT_STACK}`;
    ctx.fillText(c.val, c.x, c.y + 106);

    ctx.fillStyle = '#71717a';
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText(c.lbl, c.x, c.y + 150);
  }

  // Clean hairline #1 movie teaser
  const top = stats.topMovies[0];
  if (top) {
    const ty = gridTop + rowH * 2 + 56;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fbbf24';
    ctx.font = `700 20px ${FONT_STACK}`;
    ctx.fillText(
      lang === 'th' ? 'อันดับ 1 ของบ้านในปี 2026' : '#1 FAMILY FAVORITE OF 2026',
      gx,
      ty
    );
    ctx.fillStyle = '#fafafa';
    ctx.font = `800 38px ${FONT_STACK}`;
    ctx.fillText(truncateText(ctx, top.movie.title, gw - 180), gx, ty + 54);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = `800 44px ${FONT_STACK}`;
    ctx.fillText(`★ ${top.averageScore.toFixed(1)}`, gx + gw, ty + 48);
  }
}

function drawSlide1TopMovies(
  ctx: CanvasRenderingContext2D,
  stats: Wrapped2026Stats,
  lang: 'th' | 'en',
  posters: (HTMLImageElement | null)[]
) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th' ? 'หนังแห่งปี 2026' : 'TOP MOVIES OF 2026',
    84,
    206
  );

  ctx.fillStyle = '#fafafa';
  ctx.font = `800 52px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th' ? 'หนังที่เราชอบที่สุด' : 'Our Highest Rated Films',
    84,
    268
  );

  const hero = stats.topMovies[0];
  if (!hero) {
    ctx.fillStyle = '#71717a';
    ctx.font = `600 28px ${FONT_STACK}`;
    ctx.fillText(lang === 'th' ? 'ยังไม่มีข้อมูลภาพยนตร์' : 'No movies yet', 84, 420);
    return;
  }

  drawHairline(ctx, 84, 304, WIDTH - 84, 304);

  // Borderless Hero #1
  const heroPoster = posters[0];
  if (heroPoster) {
    drawImageCover(ctx, heroPoster, 84, 336, 186, 279, 20);
  } else {
    drawPosterFallback(ctx, 84, 336, 186, 279, 20, hero.movie.title);
  }

  const textX = 308;
  const maxTW = WIDTH - 84 - textX;

  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText(lang === 'th' ? 'อันดับ 1 แห่งปี 2026' : 'NO. 1 OF 2026', textX, 392);

  ctx.fillStyle = '#fafafa';
  ctx.font = `800 44px ${FONT_STACK}`;
  ctx.fillText(truncateText(ctx, hero.movie.title, maxTW), textX, 452);

  ctx.fillStyle = '#fbbf24';
  ctx.font = `800 62px ${FONT_STACK}`;
  const scoreTxt = `★ ${hero.averageScore.toFixed(1)}`;
  ctx.fillText(scoreTxt, textX, 532);

  ctx.fillStyle = '#71717a';
  ctx.font = `600 23px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th'
      ? `/ 10  ·  ${hero.raterCount} คนให้คะแนน`
      : `/ 10  ·  ${hero.raterCount} ratings`,
    textX + ctx.measureText(scoreTxt).width + 16,
    526
  );

  if (hero.topQuote) {
    ctx.fillStyle = '#a1a1aa';
    ctx.font = `500 22px ${FONT_STACK}`;
    ctx.fillText(
      truncateText(ctx, `“${hero.topQuote.text}” — ${hero.topQuote.author}`, maxTW),
      textX,
      586
    );
  }

  // Borderless hairline-divided Ranks 2–5
  let rowY = 650;
  const rowH = 128;
  for (let i = 1; i < Math.min(stats.topMovies.length, 5); i += 1) {
    drawHairline(ctx, 84, rowY, WIDTH - 84, rowY);
    const item = stats.topMovies[i];

    ctx.textAlign = 'center';
    ctx.fillStyle = '#71717a';
    ctx.font = `800 32px ${FONT_STACK}`;
    ctx.fillText(String(i + 1), 108, rowY + 75);

    const rowPoster = posters[i];
    if (rowPoster) {
      drawImageCover(ctx, rowPoster, 152, rowY + 18, 62, 92, 10);
    } else {
      drawPosterFallback(ctx, 152, rowY + 18, 62, 92, 10, item.movie.title);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fafafa';
    ctx.font = `700 32px ${FONT_STACK}`;
    ctx.fillText(truncateText(ctx, item.movie.title, WIDTH - 420), 240, rowY + 58);

    ctx.fillStyle = '#71717a';
    ctx.font = `500 20px ${FONT_STACK}`;
    ctx.fillText(
      lang === 'th' ? `${item.raterCount} คนให้คะแนน` : `${item.raterCount} ratings`,
      240,
      rowY + 92
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = `800 34px ${FONT_STACK}`;
    ctx.fillText(`★ ${item.averageScore.toFixed(1)}`, WIDTH - 84, rowY + 74);

    rowY += rowH;
  }
}

function drawSlide2Members(
  ctx: CanvasRenderingContext2D,
  stats: Wrapped2026Stats,
  lang: 'th' | 'en'
) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th' ? 'อันดับการมีส่วนร่วม 2026' : '2026 PARTICIPATION',
    84,
    206
  );

  ctx.fillStyle = '#fafafa';
  ctx.font = `800 52px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th' ? 'ใครอินกับหนังมากที่สุด' : 'Most Active Family Members',
    84,
    268
  );

  const mvp = stats.memberRankings[0];
  if (!mvp) {
    ctx.fillStyle = '#71717a';
    ctx.font = `600 28px ${FONT_STACK}`;
    ctx.fillText(lang === 'th' ? 'ยังไม่มีข้อมูลสมาชิก' : 'No member data yet', 84, 420);
    return;
  }

  drawHairline(ctx, 84, 304, WIDTH - 84, 304);

  // Borderless MVP Spotlight
  ctx.fillStyle = mvp.color;
  ctx.beginPath();
  ctx.arc(104, 378, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText(lang === 'th' ? mvp.badgeTh : mvp.badgeEn, 134, 385);

  ctx.fillStyle = '#fafafa';
  ctx.font = `800 58px ${FONT_STACK}`;
  ctx.fillText(truncateText(ctx, mvp.person.name, 640), 84, 456);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = `600 24px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th'
      ? `ให้คะแนน ${mvp.ratingsCount} เรื่อง  ·  เฉลี่ย ${mvp.averageGiven.toFixed(1)}/10`
      : `${mvp.ratingsCount} rated  ·  avg ${mvp.averageGiven.toFixed(1)}/10`,
    84,
    502
  );

  if (mvp.favoriteMovie) {
    ctx.fillStyle = '#71717a';
    ctx.font = `500 21px ${FONT_STACK}`;
    ctx.fillText(
      truncateText(
        ctx,
        lang === 'th'
          ? `เรื่องโปรด: ${mvp.favoriteMovie.title} (★ ${mvp.favoriteMovie.score.toFixed(1)})`
          : `Favorite: ${mvp.favoriteMovie.title} (★ ${mvp.favoriteMovie.score.toFixed(1)})`,
        WIDTH - 168
      ),
      84,
      542
    );
  }

  // Borderless hairline-divided Leaderboard
  const maxCount = Math.max(1, ...stats.memberRankings.map((m) => m.ratingsCount));
  let y = 586;
  const rowH = 122;

  for (let i = 0; i < Math.min(stats.memberRankings.length, 5); i += 1) {
    drawHairline(ctx, 84, y, WIDTH - 84, y);
    const member = stats.memberRankings[i];

    ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#fbbf24' : '#71717a';
    ctx.font = `800 26px ${FONT_STACK}`;
    ctx.fillText(`${i + 1}`, 84, y + 54);

    ctx.fillStyle = member.color;
    ctx.beginPath();
    ctx.arc(132, y + 46, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fafafa';
    ctx.font = `700 30px ${FONT_STACK}`;
    const nameStr = truncateText(ctx, member.person.name, 420);
    ctx.fillText(nameStr, 158, y + 54);

    ctx.fillStyle = i === 0 ? '#fbbf24' : '#71717a';
    ctx.font = `500 18px ${FONT_STACK}`;
    ctx.fillText(
      lang === 'th' ? member.badgeTh : member.badgeEn,
      158 + ctx.measureText(nameStr).width + 18,
      y + 52
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fafafa';
    ctx.font = `800 28px ${FONT_STACK}`;
    ctx.fillText(
      lang === 'th' ? `${member.ratingsCount} เรื่อง` : `${member.ratingsCount} films`,
      WIDTH - 84,
      y + 54
    );

    const barX = 158;
    const trackW = WIDTH - 84 - barX;
    drawRoundedRect(ctx, barX, y + 78, trackW, 12, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();

    const fillW = Math.max(member.ratingsCount > 0 ? 16 : 0, (member.ratingsCount / maxCount) * trackW);
    if (fillW > 0) {
      drawRoundedRect(ctx, barX, y + 78, fillW, 12, 6);
      ctx.fillStyle = member.color;
      ctx.fill();
    }

    y += rowH;
  }
}

function drawSlide3SummaryPoster(
  ctx: CanvasRenderingContext2D,
  stats: Wrapped2026Stats,
  lang: 'th' | 'en',
  heroPoster: HTMLImageElement | null
) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText('HAPPY NEW YEAR 2027', WIDTH / 2, 194);

  ctx.fillStyle = '#fafafa';
  ctx.font = `800 52px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th' ? 'โปสเตอร์สรุปปี 2026' : '2026 Family Poster',
    WIDTH / 2,
    254
  );

  // Borderless Hero #1 Movie
  const hero = stats.topMovies[0];
  const posterW = 280;
  const posterH = 420;
  const posterX = 84;
  const posterY = 304;

  if (heroPoster) {
    drawImageCover(ctx, heroPoster, posterX, posterY, posterW, posterH, 22);
  } else {
    drawPosterFallback(ctx, posterX, posterY, posterW, posterH, 22, hero?.movie.title || '2026');
  }

  const rx = 406;
  const rw = WIDTH - 84 - rx;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText(lang === 'th' ? 'อันดับ 1 ของบ้าน' : '#1 FAMILY MOVIE', rx, 344);

  ctx.fillStyle = '#fafafa';
  ctx.font = `800 40px ${FONT_STACK}`;
  ctx.fillText(truncateText(ctx, hero?.movie.title || '—', rw), rx, 400);

  ctx.fillStyle = '#fbbf24';
  ctx.font = `800 58px ${FONT_STACK}`;
  ctx.fillText(hero ? `★ ${hero.averageScore.toFixed(1)}` : '—', rx, 472);

  ctx.fillStyle = '#71717a';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(lang === 'th' ? '3 อันดับสูงสุดในปี 2026' : 'TOP 3 OF 2026', rx, 536);

  let ly = 582;
  for (let i = 0; i < Math.min(stats.topMovies.length, 3); i += 1) {
    const item = stats.topMovies[i];
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#fbbf24' : '#71717a';
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText(`${i + 1}.`, rx, ly);

    ctx.fillStyle = '#fafafa';
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillText(truncateText(ctx, item.movie.title, rw - 110), rx + 36, ly);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillText(item.averageScore.toFixed(1), WIDTH - 84, ly);
    ly += 50;
  }

  // Hairline divider -> Top 3 Active Members (no card box)
  drawHairline(ctx, 84, 764, WIDTH - 84, 764);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717a';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th' ? 'อันดับสมาชิกที่มีส่วนร่วม' : 'TOP 3 ACTIVE MEMBERS',
    84,
    808
  );

  const topMembers = stats.memberRankings.slice(0, 3);
  topMembers.forEach((m, idx) => {
    const my = 856 + idx * 50;
    ctx.textAlign = 'left';
    ctx.fillStyle = idx === 0 ? '#fbbf24' : '#71717a';
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText(`${idx + 1}.`, 84, my);

    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.arc(132, my - 8, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = idx === 0 ? '#fafafa' : '#d4d4d8';
    ctx.font = idx === 0 ? `800 26px ${FONT_STACK}` : `600 24px ${FONT_STACK}`;
    const nameStr = truncateText(ctx, m.person.name, 460);
    ctx.fillText(nameStr, 158, my);

    if (idx === 0 && m.ratingsCount > 0) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = `700 18px ${FONT_STACK}`;
      ctx.fillText('MVP', 158 + ctx.measureText(nameStr).width + 16, my - 2);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = idx === 0 ? '#fafafa' : '#a1a1aa';
    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillText(
      lang === 'th' ? `${m.ratingsCount} เรื่อง` : `${m.ratingsCount} films`,
      WIDTH - 84,
      my
    );
  });

  // Hairline divider -> 3-column summary strip (no card boxes)
  drawHairline(ctx, 84, 1004, WIDTH - 84, 1004);

  const stripW = (WIDTH - 168) / 3;
  const stripItems = [
    { val: String(stats.totalMovies), lbl: lang === 'th' ? 'เรื่องที่ดู' : 'Movies', col: '#fafafa' },
    { val: stats.familyAverage > 0 ? stats.familyAverage.toFixed(1) : '—', lbl: lang === 'th' ? 'คะแนนเฉลี่ย' : 'Avg Score', col: '#fbbf24' },
    { val: String(stats.totalRatings), lbl: lang === 'th' ? 'ครั้งให้คะแนน' : 'Ratings', col: '#ef4444' },
  ];

  stripItems.forEach((it, idx) => {
    const cx = 84 + stripW * idx + stripW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = it.col;
    ctx.font = `800 58px ${FONT_STACK}`;
    ctx.fillText(it.val, cx, 1084);

    ctx.fillStyle = '#71717a';
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText(it.lbl, cx, 1122);
  });

  // Clean sign-off text (no red bordered box)
  drawHairline(ctx, 84, 1158, WIDTH - 84, 1158);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d4d4d8';
  ctx.font = `600 24px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'th'
      ? 'เจอกันใหม่กับหนังสนุก ๆ ในปี 2027'
      : 'See you at the movies in 2027',
    WIDTH / 2,
    1204
  );
}

export async function renderWrappedSlideToBlob(
  slideIndex: number,
  stats: Wrapped2026Stats,
  lang: 'th' | 'en'
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize Canvas 2D context');
  }

  const logoPromise = loadImageSafe('/webicon.png?v=2');
  const posterPromises =
    slideIndex === 1
      ? stats.topMovies.slice(0, 5).map((m) => loadImageSafe(m.movie.poster_url || ''))
      : slideIndex === 3 && stats.topMovies[0]
        ? [loadImageSafe(stats.topMovies[0].movie.poster_url || '')]
        : [];

  const [logoImg, ...posters] = await Promise.all([logoPromise, ...posterPromises]);

  drawBackdrop(ctx);
  drawBrandBar(ctx, logoImg);

  if (slideIndex === 0) {
    drawSlide0Overview(ctx, stats, lang);
  } else if (slideIndex === 1) {
    drawSlide1TopMovies(ctx, stats, lang, posters);
  } else if (slideIndex === 2) {
    drawSlide2Members(ctx, stats, lang);
  } else {
    drawSlide3SummaryPoster(ctx, stats, lang, posters[0] || null);
  }

  drawWatermarkFooter(ctx);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to encode canvas to PNG blob'));
        }
      },
      'image/png',
      1
    );
  });
}

export async function copyWrappedImageToClipboard(
  getBlob: () => Promise<Blob>
): Promise<'copied'> {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    throw new Error('INSECURE_CONTEXT');
  }

  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    throw new Error('CLIPBOARD_UNSUPPORTED');
  }

  const blobPromise = getBlob();

  // Safari-safe path: pass Promise<Blob> directly inside the user gesture turn
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blobPromise }),
    ]);
    return 'copied';
  } catch {
    // Fallback for older Chromium requiring a resolved Blob inside ClipboardItem
    const blob = await blobPromise;
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blob }),
    ]);
    return 'copied';
  }
}
