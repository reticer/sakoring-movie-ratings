import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Star,
  Copy,
  Check,
  Loader2,
  ArrowUpRight,
  MessageSquare,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Modal } from '../ui/Modal';
import { useApp } from '../../contexts/AppContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { computeWrapped2026Stats } from '../../utils/wrapped2026';
import {
  renderWrappedSlideToBlob,
  copyWrappedImageToClipboard,
} from '../../utils/wrapped2026Canvas';

interface NewYear2026ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDismissToday: () => void;
}

const TOTAL_SLIDES = 4;
const SPARK_COLORS = ['#fbbf24', '#fef08a', '#f59e0b', '#ef4444', '#f97316', '#fb7185'];

interface Spark {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
}

const FireworksBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(resize)
        : null;
    if (observer && canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    if (prefersReducedMotion) {
      const staticPoints = [
        [0.14, 0.16, '#fbbf24', 2.2, 0.35],
        [0.86, 0.18, '#fef08a', 2.5, 0.4],
        [0.2, 0.32, '#ef4444', 1.8, 0.28],
        [0.82, 0.34, '#f59e0b', 2, 0.32],
        [0.12, 0.68, '#fbbf24', 1.8, 0.25],
        [0.89, 0.72, '#ef4444', 2, 0.25],
      ] as const;
      ctx.clearRect(0, 0, width, height);
      for (const [rx, ry, color, r, a] of staticPoints) {
        ctx.globalAlpha = a;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(rx * width, ry * height, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return () => {
        observer?.disconnect();
      };
    }

    const sparks: Spark[] = [];
    let rafId = 0;
    const openingTimers: number[] = [];
    let nextBurstAt = performance.now() + 650;

    const spawnBurst = (forceSide?: 'left' | 'right') => {
      const isLeft = forceSide ? forceSide === 'left' : Math.random() < 0.5;
      const isLowerSide = Math.random() < 0.25;
      const bx = width * (isLeft ? 0.08 + Math.random() * 0.28 : 0.64 + Math.random() * 0.28);
      const by = height * (isLowerSide ? 0.68 + Math.random() * 0.18 : 0.08 + Math.random() * 0.36);
      const count = 28 + Math.floor(Math.random() * 15);
      const baseColor = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)];

      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.24;
        const speed = 1.0 + Math.random() * 1.8;
        sparks.push({
          x: bx,
          y: by,
          px: bx,
          py: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 0.6 + Math.random() * 0.25,
          decay: 0.0075 + Math.random() * 0.0065,
          size: 1.5 + Math.random() * 1.6,
          color: i % 4 === 0 ? '#fef08a' : baseColor,
        });
      }
    };

    // Opening 3-burst staggered volley
    spawnBurst('left');
    openingTimers.push(window.setTimeout(() => spawnBurst('right'), 260));
    openingTimers.push(window.setTimeout(() => spawnBurst(), 520));

    const tick = (now: number) => {
      if (now >= nextBurstAt) {
        if (Math.random() < 0.35) {
          spawnBurst('left');
          spawnBurst('right');
        } else {
          spawnBurst();
        }
        nextBurstAt = now + 550 + Math.random() * 400;
      }

      ctx.clearRect(0, 0, width, height);

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.px = s.x;
        s.py = s.y;
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.955;
        s.vy = s.vy * 0.955 + 0.028;
        s.alpha -= s.decay;

        if (s.alpha <= 0.01) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = s.alpha * 0.6;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size * 0.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.px, s.py);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      openingTimers.forEach((id) => window.clearTimeout(id));
      observer?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-30"
    />
  );
};

const NewYear2026Modal: React.FC<NewYear2026ModalProps> = ({
  isOpen,
  onClose,
  onDismissToday,
}) => {
  const { movies, people, watchLogs, navigate } = useApp();
  const { language } = useLanguage();
  const isTh = language === 'th';

  const stats = useMemo(
    () => computeWrapped2026Stats(movies, people, watchLogs),
    [movies, people, watchLogs]
  );

  const [activeSlide, setActiveSlide] = useState(0);
  const [direction, setDirection] = useState(1);
  const [expandedMovieId, setExpandedMovieId] = useState<number | null>(null);
  const [expandedMemberId, setExpandedMemberId] = useState<number | null>(null);
  const [shareStatus, setShareStatus] = useState<'idle' | 'loading' | 'copied'>('idle');
  const touchStartX = useRef<number | null>(null);

  const goToSlide = (next: number) => {
    const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, next));
    if (clamped === activeSlide) return;
    setDirection(clamped > activeSlide ? 1 : -1);
    setActiveSlide(clamped);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) >= 45) {
      if (delta < 0) {
        goToSlide(activeSlide + 1);
      } else {
        goToSlide(activeSlide - 1);
      }
    }
  };

  const handleShare = async () => {
    if (shareStatus === 'loading') return;
    setShareStatus('loading');
    try {
      await copyWrappedImageToClipboard(() =>
        renderWrappedSlideToBlob(activeSlide, stats, language)
      );
      setShareStatus('copied');
      toast.success(
        isTh ? 'คัดลอกรูปภาพแล้ว! กดวางได้เลย' : 'Image copied! Paste anywhere.'
      );
      window.setTimeout(() => setShareStatus('idle'), 1800);
    } catch (err) {
      setShareStatus('idle');
      if (err instanceof Error && err.message === 'INSECURE_CONTEXT') {
        toast.error(
          isTh
            ? 'การคัดลอกรูปต้องเปิดผ่าน localhost หรือ HTTPS'
            : 'Image copy requires localhost or HTTPS'
        );
        return;
      }
      toast.error(
        isTh
          ? 'เบราว์เซอร์ไม่รองรับการคัดลอกรูปภาพ'
          : 'Could not copy image to clipboard'
      );
    }
  };

  const handleDismissToday = () => {
    onDismissToday();
    toast.success(isTh ? 'จะไม่แสดงอีกครั้งในวันนี้' : 'Hidden for today');
  };

  const handleOpenMovie = (movieId: number) => {
    onClose();
    navigate('/movies/detail', { id: movieId });
  };

  const maxMemberRatings = Math.max(
    1,
    ...stats.memberRankings.map((m) => m.ratingsCount)
  );

  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 32 : -32,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (dir: number) => ({
      x: dir > 0 ? -32 : 32,
      opacity: 0,
    }),
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="md"
      showCloseButton={false}
      ariaLabel="SAKORING 2026 New Year Wrapped"
      className="!bg-[#0a0a0a] !border-0 shadow-[0_24px_80px_rgba(0,0,0,0.92)] overflow-hidden relative"
    >
      <FireworksBackdrop />

      {/* Top Story Progress Bar & Minimal Brand Header */}
      <div className="relative z-10 px-6 pt-5 pb-3.5 shrink-0">
        <div className="grid grid-cols-4 gap-1.5 mb-4">
          {Array.from({ length: TOTAL_SLIDES }, (_, idx) => {
            const isPast = idx < activeSlide;
            const isCurrent = idx === activeSlide;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => goToSlide(idx)}
                className="py-1.5 -my-1.5 cursor-pointer"
              >
                <span className="block h-[2px] rounded-full bg-white/15 overflow-hidden">
                  <span
                    className={`block h-full rounded-full transition-all duration-300 ${
                      isCurrent
                        ? 'w-full bg-white'
                        : isPast
                          ? 'w-full bg-white/45'
                          : 'w-0'
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/webicon.png?v=2"
              alt="SAKORING"
              className="w-6 h-6 shrink-0 object-contain"
            />
            <span className="text-sm font-black tracking-[0.08em] text-slate-50 uppercase">
              SAKORING
            </span>
            <span className="text-xs font-semibold text-amber-400">
              2026
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isTh ? 'ปิด' : 'Close'}
            className="p-1.5 -mr-1.5 text-slate-400 hover:text-white transition-colors shrink-0"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Interactive Swipeable Slide Body */}
      <div
        className="relative z-10 flex-1 overflow-y-auto px-6 py-4 min-h-[430px] max-h-[66vh] select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Minimal desktop side arrows */}
        {activeSlide > 0 && (
          <button
            type="button"
            aria-label={isTh ? 'ก่อนหน้า' : 'Previous'}
            onClick={() => goToSlide(activeSlide - 1)}
            className="hidden sm:flex absolute left-1.5 top-1/2 -translate-y-1/2 z-20 p-1.5 text-slate-500 hover:text-white items-center justify-center transition-colors"
          >
            <ChevronLeft size={18} strokeWidth={2} />
          </button>
        )}
        {activeSlide < TOTAL_SLIDES - 1 && (
          <button
            type="button"
            aria-label={isTh ? 'ถัดไป' : 'Next'}
            onClick={() => goToSlide(activeSlide + 1)}
            className="hidden sm:flex absolute right-1.5 top-1/2 -translate-y-1/2 z-20 p-1.5 text-slate-500 hover:text-white items-center justify-center transition-colors"
          >
            <ChevronRight size={18} strokeWidth={2} />
          </button>
        )}

        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={activeSlide}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="sm:px-3"
          >
            {/* Slide 0: Year Overview */}
            {activeSlide === 0 && (
              <div className="flex flex-col items-center text-center pt-3 pb-2">
                <span className="text-[11px] font-semibold tracking-[0.22em] text-amber-400 uppercase">
                  Happy New Year 2027
                </span>

                <div className="text-[84px] sm:text-[96px] font-black leading-none tracking-[-0.04em] text-slate-50 mt-2 mb-3 tabular-nums">
                  2026
                </div>

                <h3 className="text-lg font-bold text-slate-100">
                  {isTh ? 'สรุปความสุขจากหนังทั้งปีของบ้านเรา' : 'Our Family Year in Movies'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {isTh
                    ? 'เฉพาะภาพยนตร์ที่เข้าฉายในปี 2026'
                    : '2026 movie releases watched & rated together'}
                </p>

                {/* Borderless hairline 2x2 stat grid */}
                <div className="grid grid-cols-2 w-full mt-8 border-t border-white/[0.08]">
                  <div className="py-5 px-4 text-left border-r border-b border-white/[0.08]">
                    <div className="text-3xl font-black text-slate-50 tabular-nums">
                      {stats.totalMovies}
                    </div>
                    <div className="text-xs font-medium text-slate-500 mt-1">
                      {isTh ? 'ภาพยนตร์ทั้งหมด' : 'Movies Watched'}
                    </div>
                  </div>
                  <div className="py-5 px-4 text-left border-b border-white/[0.08]">
                    <div className="text-3xl font-black text-amber-400 tabular-nums flex items-center gap-1.5">
                      <Star size={18} className="fill-amber-400 text-amber-400" />
                      {stats.familyAverage > 0 ? stats.familyAverage.toFixed(1) : '—'}
                    </div>
                    <div className="text-xs font-medium text-slate-500 mt-1">
                      {isTh ? 'คะแนนเฉลี่ยครอบครัว' : 'Family Average'}
                    </div>
                  </div>
                  <div className="py-5 px-4 text-left border-r border-white/[0.08]">
                    <div className="text-3xl font-black text-red-500 tabular-nums">
                      {stats.totalRatings}
                    </div>
                    <div className="text-xs font-medium text-slate-500 mt-1">
                      {isTh ? 'ครั้งที่ให้คะแนน' : 'Total Ratings'}
                    </div>
                  </div>
                  <div className="py-5 px-4 text-left">
                    <div className="text-3xl font-black text-slate-50 tabular-nums">
                      {stats.activeMembersCount}
                    </div>
                    <div className="text-xs font-medium text-slate-500 mt-1">
                      {isTh ? 'สมาชิกที่มีส่วนร่วม' : 'Active Members'}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 mt-6">
                  {isTh ? 'ปัดซ้ายหรือกดลูกศรเพื่อดูอันดับ →' : 'Swipe or tap next to explore →'}
                </p>
              </div>
            )}

            {/* Slide 1: Top Movies of 2026 */}
            {activeSlide === 1 && (
              <div>
                <div className="mb-4">
                  <span className="text-[11px] font-semibold tracking-[0.18em] text-amber-400 uppercase">
                    {isTh ? 'หนังแห่งปี 2026' : 'Top Movies of 2026'}
                  </span>
                  <h3 className="text-2xl font-black text-slate-50 tracking-tight mt-0.5">
                    {isTh ? 'หนังที่เราชอบที่สุด' : 'Our Highest Rated Films'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isTh ? 'แตะที่แต่ละเรื่องเพื่อดูคะแนนรายคน' : 'Tap any movie to view scores'}
                  </p>
                </div>

                {stats.topMovies.length === 0 ? (
                  <div className="py-14 text-center text-sm text-slate-500">
                    {isTh ? 'ยังไม่มีข้อมูลภาพยนตร์ที่เข้าฉายในปี 2026' : 'No 2026 releases rated yet'}
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                    {stats.topMovies.map((entry, idx) => {
                      const isExpanded = expandedMovieId === entry.movie.id;
                      const isHero = idx === 0;
                      return (
                        <div key={entry.movie.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMovieId(isExpanded ? null : entry.movie.id)
                            }
                            className={`w-full flex items-center gap-3.5 text-left transition-opacity hover:opacity-90 ${
                              isHero ? 'py-4' : 'py-3'
                            }`}
                          >
                            <span
                              className={`w-5 text-center font-black shrink-0 tabular-nums ${
                                isHero ? 'text-base text-amber-400' : 'text-sm text-slate-500'
                              }`}
                            >
                              {idx + 1}
                            </span>

                            {entry.movie.poster_url ? (
                              <img
                                src={entry.movie.poster_url}
                                alt={entry.movie.title}
                                className={`${
                                  isHero ? 'w-14 h-[84px] rounded-xl' : 'w-10 h-[60px] rounded-lg'
                                } object-cover shrink-0 bg-zinc-900`}
                              />
                            ) : (
                              <div
                                className={`${
                                  isHero ? 'w-14 h-[84px] rounded-xl' : 'w-10 h-[60px] rounded-lg'
                                } bg-zinc-900 flex items-center justify-center text-xs font-bold text-slate-500 shrink-0`}
                              >
                                {entry.movie.title.charAt(0)}
                              </div>
                            )}

                            <div className="flex-1 min-w-0">
                              <div
                                className={`${
                                  isHero ? 'text-base font-black' : 'text-sm font-bold'
                                } text-slate-50 truncate`}
                              >
                                {entry.movie.title}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                                <span>
                                  {isTh
                                    ? `${entry.raterCount} คนให้คะแนน`
                                    : `${entry.raterCount} ratings`}
                                </span>
                                {isHero && (
                                  <span className="text-amber-400 font-semibold">
                                    {isTh ? '· อันดับ 1' : '· #1'}
                                  </span>
                                )}
                              </div>
                              {isHero && entry.topQuote && !isExpanded && (
                                <p className="text-[11px] text-slate-400 italic truncate mt-1">
                                  “{entry.topQuote.text}” — {entry.topQuote.author}
                                </p>
                              )}
                            </div>

                            <div
                              className={`shrink-0 flex items-center gap-1 font-black tabular-nums ${
                                isHero ? 'text-lg text-amber-400' : 'text-sm text-amber-400/90'
                              }`}
                            >
                              <Star size={isHero ? 14 : 12} className="fill-amber-400 text-amber-400" />
                              <span>{entry.averageScore.toFixed(1)}</span>
                            </div>
                          </button>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="pl-9 pr-1 pb-3.5 pt-1 space-y-2">
                                  {entry.scores.length > 0 ? (
                                    <div className="space-y-1.5">
                                      {entry.scores.map((s) => (
                                        <div key={`${entry.movie.id}-${s.personId}`} className="text-xs">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="flex items-center gap-2 text-slate-300 font-medium min-w-0 truncate">
                                              <span
                                                className="w-2 h-2 rounded-full shrink-0"
                                                style={{ backgroundColor: s.color }}
                                              />
                                              <span className="truncate">{s.name}</span>
                                            </span>
                                            <span className="text-amber-400 font-bold tabular-nums shrink-0">
                                              {s.score.toFixed(1)}
                                            </span>
                                          </div>
                                          {s.comment && (
                                            <p className="text-[11px] text-slate-500 italic pl-4 mt-0.5">
                                              “{s.comment}”
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-slate-500">
                                      {isTh ? 'ไม่มีรายละเอียดคะแนนรายบุคคล' : 'No individual breakdown'}
                                    </p>
                                  )}

                                  <div className="pt-1 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenMovie(entry.movie.id)}
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-500 hover:text-red-400 transition-colors"
                                    >
                                      {isTh ? 'เปิดหน้ารายละเอียด' : 'View details'}
                                      <ArrowUpRight size={12} />
                                    </button>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Slide 2: Most Active Members */}
            {activeSlide === 2 && (
              <div>
                <div className="mb-4">
                  <span className="text-[11px] font-semibold tracking-[0.18em] text-amber-400 uppercase">
                    {isTh ? 'อันดับการมีส่วนร่วม 2026' : '2026 Participation'}
                  </span>
                  <h3 className="text-2xl font-black text-slate-50 tracking-tight mt-0.5">
                    {isTh ? 'ใครอินกับหนังมากที่สุด' : 'Most Active Members'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isTh ? 'แตะที่ชื่อเพื่อดูเรื่องโปรดและค่าเฉลี่ย' : 'Tap a member for details'}
                  </p>
                </div>

                {stats.memberRankings.length === 0 ? (
                  <div className="py-14 text-center text-sm text-slate-500">
                    {isTh ? 'ยังไม่มีข้อมูลสมาชิก' : 'No member data yet'}
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                    {stats.memberRankings.map((member, idx) => {
                      const isMvp = idx === 0 && member.ratingsCount > 0;
                      const isExpanded = expandedMemberId === member.person.id;
                      const widthPct =
                        member.ratingsCount > 0
                          ? Math.max(6, Math.round((member.ratingsCount / maxMemberRatings) * 100))
                          : 0;

                      return (
                        <div key={member.person.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMemberId(isExpanded ? null : member.person.id)
                            }
                            className="w-full py-3.5 text-left transition-opacity hover:opacity-90"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-4 text-center text-xs font-black shrink-0 tabular-nums ${
                                    isMvp ? 'text-amber-400' : 'text-slate-500'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: member.color }}
                                />
                                <div className="min-w-0">
                                  <span className="text-sm font-bold text-slate-50 truncate block">
                                    {member.person.name}
                                  </span>
                                  <span
                                    className={`text-[11px] block truncate ${
                                      isMvp ? 'text-amber-400 font-medium' : 'text-slate-500'
                                    }`}
                                  >
                                    {isTh ? member.badgeTh : member.badgeEn}
                                  </span>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-sm font-black text-slate-100 tabular-nums">
                                  {member.ratingsCount}
                                </span>
                                <span className="text-[11px] text-slate-500 ml-1">
                                  {isTh ? 'เรื่อง' : 'films'}
                                </span>
                              </div>
                            </div>

                            <div className="mt-2.5 ml-[26px] h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${widthPct}%` }}
                                transition={{ duration: 0.65, delay: idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                                className="h-full rounded-full"
                                style={{ backgroundColor: member.color }}
                              />
                            </div>
                          </button>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="pl-[26px] pb-3.5 pt-0.5 space-y-1.5 text-xs">
                                  <div className="flex items-center justify-between text-slate-300">
                                    <span className="text-slate-500">
                                      {isTh ? 'คะแนนเฉลี่ยที่ให้' : 'Average given'}
                                    </span>
                                    <span className="font-bold text-amber-400 tabular-nums">
                                      {member.ratingsCount > 0
                                        ? `${member.averageGiven.toFixed(1)} / 10`
                                        : '—'}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-slate-300">
                                    <span className="text-slate-500 inline-flex items-center gap-1">
                                      <MessageSquare size={11} />
                                      {isTh ? 'คอมเมนต์รีวิว' : 'Reviews written'}
                                    </span>
                                    <span className="font-semibold tabular-nums">
                                      {member.commentsCount}
                                    </span>
                                  </div>
                                  {member.favoriteMovie && (
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                      <span className="text-slate-500 shrink-0">
                                        {isTh ? 'เรื่องโปรดที่สุด' : 'Favorite film'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenMovie(member.favoriteMovie!.id)}
                                        className="text-right font-semibold text-slate-100 hover:text-amber-400 truncate transition-colors"
                                      >
                                        {member.favoriteMovie.title} (★ {member.favoriteMovie.score.toFixed(1)})
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Slide 3: Borderless Editorial Summary Poster */}
            {activeSlide === 3 && (
              <div className="flex flex-col">
                <div className="text-center mb-5">
                  <span className="text-[11px] font-semibold tracking-[0.22em] text-amber-400 uppercase">
                    Happy New Year 2027
                  </span>
                  <h3 className="text-xl font-black text-slate-50 tracking-tight mt-0.5">
                    {isTh ? 'การ์ดสรุปปี 2026 ของบ้านเรา' : '2026 Family Poster'}
                  </h3>
                </div>

                {/* Hero #1 Movie */}
                <div className="flex gap-4 items-center pb-5 border-b border-white/[0.07]">
                  {stats.topMovies[0]?.movie.poster_url ? (
                    <img
                      src={stats.topMovies[0].movie.poster_url}
                      alt={stats.topMovies[0].movie.title}
                      className="w-20 h-[120px] rounded-xl object-cover shrink-0 bg-zinc-900"
                    />
                  ) : (
                    <div className="w-20 h-[120px] rounded-xl bg-zinc-900 flex items-center justify-center text-base font-black text-slate-500 shrink-0">
                      2026
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <span className="text-[11px] font-semibold text-amber-400">
                      {isTh ? 'อันดับ 1 ของบ้าน' : '#1 Family Movie'}
                    </span>
                    <div className="text-lg font-black text-slate-50 leading-snug line-clamp-2 mt-0.5">
                      {stats.topMovies[0]?.movie.title || '—'}
                    </div>
                    <div className="text-2xl font-black text-amber-400 tabular-nums mt-1.5 flex items-center gap-1.5">
                      <Star size={17} className="fill-amber-400 text-amber-400" />
                      {stats.topMovies[0] ? stats.topMovies[0].averageScore.toFixed(1) : '—'}
                    </div>
                  </div>
                </div>

                {/* Top 3 Movies */}
                {stats.topMovies.length > 0 && (
                  <div className="py-4 border-b border-white/[0.07] space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500 tracking-wider uppercase">
                      {isTh ? '3 อันดับสูงสุดในปี 2026' : 'Top 3 Movies'}
                    </div>
                    <div className="space-y-1.5">
                      {stats.topMovies.slice(0, 3).map((m, idx) => (
                        <div key={m.movie.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-200 truncate">
                            <span className={`font-black mr-2 tabular-nums ${idx === 0 ? 'text-amber-400' : 'text-slate-500'}`}>
                              {idx + 1}.
                            </span>
                            {m.movie.title}
                          </span>
                          <span className="text-amber-400 font-bold tabular-nums shrink-0">
                            {m.averageScore.toFixed(1)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Top 3 Active Members */}
                {stats.memberRankings.length > 0 && (
                  <div className="py-4 border-b border-white/[0.07] space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500 tracking-wider uppercase">
                      {isTh ? 'อันดับสมาชิกที่มีส่วนร่วม' : 'Top 3 Active Members'}
                    </div>
                    <div className="space-y-1.5">
                      {stats.memberRankings.slice(0, 3).map((m, idx) => (
                        <div
                          key={m.person.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 font-black shrink-0 tabular-nums ${
                                idx === 0 ? 'text-amber-400' : 'text-slate-500'
                              }`}
                            >
                              {idx + 1}.
                            </span>
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: m.color }}
                            />
                            <span
                              className={`truncate ${
                                idx === 0 ? 'font-bold text-slate-50' : 'font-medium text-slate-300'
                              }`}
                            >
                              {m.person.name}
                            </span>
                            {idx === 0 && m.ratingsCount > 0 && (
                              <span className="text-[10px] font-bold text-amber-400 shrink-0">
                                MVP
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-semibold text-slate-400 tabular-nums shrink-0">
                            {m.ratingsCount} {isTh ? 'เรื่อง' : 'films'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3 compact totals */}
                <div className="pt-4 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-xl font-black text-slate-50 tabular-nums">
                      {stats.totalMovies}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {isTh ? 'เรื่อง' : 'Films'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-black text-amber-400 tabular-nums">
                      {stats.familyAverage > 0 ? stats.familyAverage.toFixed(1) : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {isTh ? 'เฉลี่ย' : 'Avg'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-black text-red-500 tabular-nums">
                      {stats.totalRatings}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {isTh ? 'โหวต' : 'Ratings'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer: Bottom-left "ไม่แสดงอีกในวันนี้" | Bottom-right "แชร์" */}
      <div className="relative z-10 px-6 py-4 border-t border-white/[0.06] bg-[#0a0a0a]/90 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={handleDismissToday}
          className="text-xs font-medium text-slate-500 hover:text-slate-200 transition-colors py-1.5"
        >
          {isTh ? 'ไม่แสดงอีกในวันนี้' : "Don't show again today"}
        </button>

        <button
          type="button"
          onClick={handleShare}
          disabled={shareStatus === 'loading'}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-red-600 hover:bg-red-500 active:scale-95 text-white text-xs font-bold transition-all disabled:opacity-60 shrink-0"
        >
          {shareStatus === 'loading' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : shareStatus === 'copied' ? (
            <Check size={14} />
          ) : (
            <Copy size={14} />
          )}
          <span>
            {shareStatus === 'copied'
              ? isTh
                ? 'คัดลอกแล้ว'
                : 'Copied'
              : isTh
                ? 'แชร์'
                : 'Share'}
          </span>
        </button>
      </div>
    </Modal>
  );
};

export default NewYear2026Modal;
