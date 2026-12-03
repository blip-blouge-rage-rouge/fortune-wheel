import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { rotationAt, sectorAtRotation, stopRotationAt, STOP_MS, velocityAt, type SpinPlan } from '../lib/spin';
import { labelLevel } from '../lib/wheel';
import { textOn, type ThemeName } from '../lib/palettes';
import { playClick } from '../audio';

export type SpinOutcome = 'done' | 'cancelled';

export interface WheelHandle {
  spin: (plan: SpinPlan) => Promise<SpinOutcome>;
  /** Екстрена зупинка: колесо швидко гальмує, результат не зараховується. */
  stop: () => void;
  highlight: (index: number | null) => void;
  rotation: () => number;
  /** Поточне зображення колеса (зі стрілкою й підсвіткою) — для картинки результату. */
  canvas: () => HTMLCanvasElement | null;
}

interface Props {
  labels: string[];
  colors: string[];
  theme: ThemeName;
  sound: boolean;
  /** Елемент, у який під час обертання пишеться назва сектору під стрілкою (ФВ-49). */
  liveLabel: React.RefObject<HTMLElement | null>;
  ariaLabel: string;
}

const TAU = Math.PI * 2;

const THEME = {
  dark: { rim: '#140a26', rimStroke: '#c084fc', glow: '#d946ef', hub: '#0b0614', hubStroke: '#22d3ee', sep: 'rgba(11,6,20,0.55)', peg: '#f5d0fe', pointer: '#ff2bd6', pointerStroke: '#ffffff' },
  light: { rim: '#ffffff', rimStroke: '#7c3aed', glow: 'rgba(124,58,237,0.35)', hub: '#ffffff', hubStroke: '#7c3aed', sep: 'rgba(255,255,255,0.7)', peg: '#7c3aed', pointer: '#7c3aed', pointerStroke: '#ffffff' },
} as const;

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid; else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo) + '…' : '';
}

export const WheelCanvas = forwardRef<WheelHandle, Props>(function WheelCanvas({ labels, colors, theme, sound, liveLabel, ariaLabel }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wheelImg = useRef<HTMLCanvasElement | null>(null);
  const rot = useRef(0);
  const sizePx = useRef(0);
  const hl = useRef<{ index: number; since: number } | null>(null);
  const raf = useRef(0);
  const stopReq = useRef(false);
  const props = useRef({ labels, colors, theme, sound });
  props.current = { labels, colors, theme, sound };

  /** Малює нерухоме зображення колеса в офскрин-канву (один раз на зміну секторів/теми). */
  const renderWheel = useCallback(() => {
    const size = sizePx.current;
    if (!size) return;
    const { labels: L, colors: C, theme: th } = props.current;
    const T = THEME[th];
    const off = wheelImg.current ?? document.createElement('canvas');
    wheelImg.current = off;
    off.width = off.height = size;
    const g = off.getContext('2d')!;
    g.clearRect(0, 0, size, size);
    const cx = size / 2;
    const R = size * 0.44;
    const n = L.length;

    // Зовнішнє кільце з неоновим світінням.
    g.save();
    g.beginPath(); g.arc(cx, cx, R * 1.06, 0, TAU);
    g.fillStyle = T.rim;
    g.shadowColor = T.glow; g.shadowBlur = size * 0.04;
    g.fill();
    g.restore();
    g.beginPath(); g.arc(cx, cx, R * 1.055, 0, TAU);
    g.lineWidth = Math.max(2, size * 0.006); g.strokeStyle = T.rimStroke; g.stroke();

    if (n === 0) {
      g.beginPath(); g.arc(cx, cx, R, 0, TAU); g.fillStyle = th === 'dark' ? '#1d1233' : '#ede9fe'; g.fill();
    }

    const a = n ? TAU / n : TAU;
    for (let i = 0; i < n; i++) {
      const s = i * a - Math.PI / 2;
      g.beginPath(); g.moveTo(cx, cx); g.arc(cx, cx, R, s, s + a); g.closePath();
      g.fillStyle = C[i]!; g.fill();
      if (n > 1) { g.lineWidth = Math.max(1, size * 0.002); g.strokeStyle = T.sep; g.stroke(); }
    }

    // Підписи (ФВ-49).
    const level = labelLevel(n);
    if (level !== 'none' && n > 0) {
      const inner = R * 0.2, outer = R * 0.9;
      const radial = outer - inner;
      const arcAt = Math.min(R * 0.62 * a, R * 0.9);
      // «Скорочений» рівень: дрібніший шрифт, текст обрізається по довжині радіуса.
      const font = Math.max(size * (level === 'short' ? 0.019 : 0.022), Math.min(size * 0.05, arcAt * 0.6));
      g.font = `600 ${font}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const mid = (i + 0.5) * a - Math.PI / 2;
        const txt = fitText(g, L[i]!, radial);
        g.save(); g.translate(cx, cx); g.rotate(mid);
        g.fillStyle = textOn(C[i]!);
        g.fillText(txt, outer, 0);
        g.restore();
      }
    }

    // «Цвяшки» на межах секторів.
    if (n > 1 && n <= 60) {
      g.fillStyle = T.peg;
      for (let i = 0; i < n; i++) {
        const ang = i * a - Math.PI / 2;
        g.beginPath(); g.arc(cx + Math.cos(ang) * R * 1.03, cx + Math.sin(ang) * R * 1.03, size * 0.0065, 0, TAU); g.fill();
      }
    }

    // Центр.
    g.save();
    g.beginPath(); g.arc(cx, cx, R * 0.15, 0, TAU);
    g.fillStyle = T.hub; g.shadowColor = T.hubStroke; g.shadowBlur = size * 0.03; g.fill();
    g.restore();
    g.beginPath(); g.arc(cx, cx, R * 0.15, 0, TAU); g.lineWidth = Math.max(2, size * 0.007); g.strokeStyle = T.hubStroke; g.stroke();
    g.beginPath(); g.arc(cx, cx, R * 0.05, 0, TAU); g.fillStyle = T.rimStroke; g.fill();
  }, []);

  const draw = useCallback((now = performance.now()) => {
    const cv = canvasRef.current, img = wheelImg.current;
    if (!cv || !img) return;
    const size = sizePx.current;
    const g = cv.getContext('2d')!;
    const T = THEME[props.current.theme];
    g.clearRect(0, 0, size, size);
    const cx = size / 2;
    g.save(); g.translate(cx, cx); g.rotate(rot.current);
    g.drawImage(img, -cx, -cx);
    const h = hl.current;
    const n = props.current.labels.length;
    if (h && n > 0) {
      const a = TAU / n, R = size * 0.44;
      const t = (now - h.since) / 1000;
      const pulse = t < 2 ? 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 10)) : 0.22;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, h.index * a - Math.PI / 2, (h.index + 1) * a - Math.PI / 2); g.closePath();
      g.fillStyle = `rgba(255,255,255,${pulse})`; g.fill();
      g.lineWidth = Math.max(2, size * 0.008); g.strokeStyle = '#ffffff';
      g.shadowColor = T.glow; g.shadowBlur = size * 0.04; g.stroke();
    }
    g.restore();

    // Вказівник угорі.
    const pw = size * 0.055, top = size * 0.02, tip = size * 0.12;
    g.save();
    g.beginPath(); g.moveTo(cx - pw, top); g.lineTo(cx + pw, top); g.lineTo(cx, tip); g.closePath();
    g.fillStyle = T.pointer; g.shadowColor = T.glow; g.shadowBlur = size * 0.03; g.fill();
    g.restore();
    g.beginPath(); g.moveTo(cx - pw, top); g.lineTo(cx + pw, top); g.lineTo(cx, tip); g.closePath();
    g.lineWidth = Math.max(1.5, size * 0.004); g.strokeStyle = T.pointerStroke; g.stroke();
  }, []);

  const pulseLoop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const step = (now: number) => {
      draw(now);
      if (hl.current && now - hl.current.since < 2100) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [draw]);

  // Розмір канви під контейнер і щільність пікселів.
  useEffect(() => {
    const wrap = wrapRef.current, cv = canvasRef.current;
    if (!wrap || !cv) return;
    const ro = new ResizeObserver(() => {
      const css = Math.floor(wrap.clientWidth);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const px = Math.max(1, Math.floor(css * dpr));
      cv.style.width = cv.style.height = `${css}px`;
      cv.width = cv.height = px;
      sizePx.current = px;
      renderWheel(); draw();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [renderWheel, draw]);

  // Перемальовування при зміні секторів чи теми.
  const key = labels.join('\u0001') + '|' + colors.join(',') + '|' + theme;
  useEffect(() => {
    if (hl.current && hl.current.index >= labels.length) hl.current = null;
    renderWheel(); draw();
    const idx = labels.length ? sectorAtRotation(rot.current, labels.length) : -1;
    if (liveLabel.current) liveLabel.current.textContent = idx >= 0 ? labels[idx]! : '';
  }, [key, renderWheel, draw]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useImperativeHandle(ref, () => ({
    rotation: () => rot.current,
    canvas: () => { draw(performance.now() + 5000); return canvasRef.current; },
    highlight: (index) => {
      hl.current = index === null ? null : { index, since: performance.now() };
      if (index === null) draw(); else pulseLoop();
    },
    stop: () => { stopReq.current = true; },
    spin: (plan) =>
      new Promise<SpinOutcome>((resolve) => {
        cancelAnimationFrame(raf.current);
        hl.current = null;
        stopReq.current = false;
        const n = plan.sectorCount;
        let lastIdx = sectorAtRotation(plan.startRotation, n);
        const t0 = performance.now();
        let stopAt: { t: number; from: number; v: number } | null = null;
        const tick = () => {
          const idx = sectorAtRotation(rot.current, n);
          if (idx !== lastIdx) {
            lastIdx = idx;
            if (props.current.sound) playClick();
            if (liveLabel.current) liveLabel.current.textContent = props.current.labels[idx] ?? '';
          }
        };
        const step = (now: number) => {
          const el = now - t0;
          if (stopReq.current && !stopAt) {
            stopAt = { t: now, from: rot.current, v: velocityAt(plan, el) };
          }
          if (stopAt) {
            const se = now - stopAt.t;
            rot.current = stopRotationAt(stopAt.from, stopAt.v, se);
            tick(); draw(now);
            if (se < STOP_MS) raf.current = requestAnimationFrame(step);
            else { rot.current %= TAU; resolve('cancelled'); }
            return;
          }
          rot.current = rotationAt(plan, el);
          tick(); draw(now);
          if (el < plan.durationMs) raf.current = requestAnimationFrame(step);
          else { rot.current = plan.endRotation % TAU; draw(now); resolve('done'); }
        };
        raf.current = requestAnimationFrame(step);
      }),
  }), [draw, pulseLoop, liveLabel]);

  return (
    <div ref={wrapRef} className="wheel-wrap">
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
    </div>
  );
});
