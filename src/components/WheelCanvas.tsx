import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { rotationAt, sectorAtRotation, stopRotationAt, STOP_MS, velocityAt, type SpinPlan } from '../lib/spin';
import type { ThemeName } from '../lib/palettes';
import { playClick } from '../audio';
import { ensureFont, getFont } from '../lib/fonts';
import { drawWheelFrame, renderWheelImage, TAU, type StaticWheel } from '../lib/wheelDraw';
import type { PointerShape } from '../store';

export type SpinOutcome = 'done' | 'cancelled';

export interface WheelHandle {
  spin: (plan: SpinPlan) => Promise<SpinOutcome>;
  /** Екстрена зупинка: колесо швидко гальмує, результат не зараховується. */
  stop: () => void;
  highlight: (index: number | null) => void;
  rotation: () => number;
  /** Поточне зображення колеса (зі стрілкою й підсвіткою) — для картинки результату. */
  canvas: () => HTMLCanvasElement | null;
  /** Стан для відтворення знімка колеса деінде (картинка результату в браузері). */
  snapshot: () => StaticWheel;
}

interface Props {
  labels: string[];
  colors: string[];
  theme: ThemeName;
  /** Елемент, у який під час обертання пишеться назва сектору під стрілкою (ФВ-49). */
  liveLabel: React.RefObject<HTMLElement | null>;
  ariaLabel: string;
  fontId: string;
  pointer: PointerShape;
  /** Лого в центрі колеса (ФВ-26). Не обертається разом із колесом. */
  logo: HTMLImageElement | null;
}

export const WheelCanvas = forwardRef<WheelHandle, Props>(function WheelCanvas({ labels, colors, theme, liveLabel, ariaLabel, fontId, pointer, logo }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wheelImg = useRef<HTMLCanvasElement | null>(null);
  const rot = useRef(0);
  const sizePx = useRef(0);
  const hl = useRef<{ index: number; since: number } | null>(null);
  const raf = useRef(0);
  const stopReq = useRef(false);
  const props = useRef({ labels, colors, theme, fontId, pointer, logo });
  props.current = { labels, colors, theme, fontId, pointer, logo };

  /** Малює нерухоме зображення колеса в офскрин-канву (один раз на зміну секторів/теми). */
  const renderWheel = useCallback(() => {
    const size = sizePx.current;
    if (!size) return;
    const off = wheelImg.current ?? document.createElement('canvas');
    wheelImg.current = off;
    off.width = off.height = size;
    renderWheelImage(off, size, props.current, Math.min(window.devicePixelRatio || 1, 2.5));
  }, []);

  const draw = useCallback((now = performance.now()) => {
    const cv = canvasRef.current, img = wheelImg.current;
    if (!cv || !img) return;
    const size = sizePx.current;
    const h = hl.current;
    let highlight: { index: number; pulse: number } | null = null;
    if (h) {
      const t = (now - h.since) / 1000;
      highlight = { index: h.index, pulse: t < 2 ? 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 10)) : 0.22 };
    }
    const { theme, pointer, logo, labels } = props.current;
    drawWheelFrame(cv, img, size, { rotation: rot.current, count: labels.length, highlight, theme, pointer, logo });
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
  const key = labels.join('\u0001') + '|' + colors.join(',') + '|' + theme + '|' + fontId + '|' + pointer + '|' + (logo?.src ?? '');

  // Після завантаження шрифту колесо перемальовується вже ним.
  useEffect(() => {
    let alive = true;
    void ensureFont(getFont(fontId)).then(() => { if (alive) { renderWheel(); draw(); } });
    return () => { alive = false; };
  }, [fontId, renderWheel, draw]);
  useEffect(() => {
    if (hl.current && hl.current.index >= labels.length) hl.current = null;
    renderWheel(); draw();
    const idx = labels.length ? sectorAtRotation(rot.current, labels.length) : -1;
    if (liveLabel.current) liveLabel.current.textContent = idx >= 0 ? labels[idx]! : '';
  }, [key, renderWheel, draw]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useImperativeHandle(ref, () => ({
    rotation: () => rot.current,
    snapshot: () => ({ labels: [...props.current.labels], colors: [...props.current.colors], rotation: rot.current, highlight: hl.current?.index ?? null }),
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
            playClick();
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
