/**
 * Малювання колеса на канві: спільне для живого колеса (WheelCanvas) і для
 * нерухомого знімка (картинка результату, відкрита в браузері з Telegram).
 */
import { labelLevel } from './wheel';
import { textOn, type ThemeName } from './palettes';
import { canvasFont, ensureFont, getFont } from './fonts';
import type { PointerShape } from '../store';

/** Контур вказівника заданої форми (ФВ-29). Вістря дивиться вниз, у колесо. */
export function pointerPath(g: CanvasRenderingContext2D, shape: PointerShape, cx: number, size: number) {
  const s = size;
  g.beginPath();
  switch (shape) {
    case 'arrow': {
      const sw = s * 0.018, hw = s * 0.05;
      g.moveTo(cx - sw, s * 0.005); g.lineTo(cx + sw, s * 0.005); g.lineTo(cx + sw, s * 0.07);
      g.lineTo(cx + hw, s * 0.07); g.lineTo(cx, s * 0.135); g.lineTo(cx - hw, s * 0.07); g.lineTo(cx - sw, s * 0.07);
      break;
    }
    case 'pin': {
      const r = s * 0.042, cy = s * 0.055;
      g.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 0.2);
      g.lineTo(cx, s * 0.135);
      break;
    }
    case 'needle': {
      const r = s * 0.026;
      g.arc(cx, s * 0.035, r, Math.PI, 0);
      g.lineTo(cx + s * 0.007, s * 0.035); g.lineTo(cx, s * 0.2); g.lineTo(cx - s * 0.007, s * 0.035); g.lineTo(cx - r, s * 0.035);
      break;
    }
    case 'gem':
      g.moveTo(cx, s * 0.005); g.lineTo(cx + s * 0.045, s * 0.055); g.lineTo(cx, s * 0.135); g.lineTo(cx - s * 0.045, s * 0.055);
      break;
    default:
      g.moveTo(cx - s * 0.055, s * 0.02); g.lineTo(cx + s * 0.055, s * 0.02); g.lineTo(cx, s * 0.12);
  }
  g.closePath();
}

export const HUB = 0.15, HUB_LOGO = 0.26;

export const TAU = Math.PI * 2;

export const THEME = {
  dark: { rim: '#140a26', rimStroke: '#c084fc', glow: '#d946ef', hub: '#0b0614', hubStroke: '#22d3ee', sep: 'rgba(11,6,20,0.55)', peg: '#f5d0fe', pointer: '#ff2bd6', pointerStroke: '#ffffff' },
  light: { rim: '#ffffff', rimStroke: '#7c3aed', glow: 'rgba(124,58,237,0.35)', hub: '#ffffff', hubStroke: '#7c3aed', sep: 'rgba(255,255,255,0.7)', peg: '#7c3aed', pointer: '#7c3aed', pointerStroke: '#ffffff' },
} as const;

export function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid; else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo) + '…' : '';
}

export interface WheelLook {
  labels: readonly string[];
  colors: readonly string[];
  theme: ThemeName;
  fontId: string;
  logo: HTMLImageElement | null;
}

/** Нерухоме зображення колеса (сектори, підписи, центр) у канву розміру size. */
export function renderWheelImage(off: HTMLCanvasElement, size: number, look: WheelLook, dpr: number): void {
  const { labels: L, colors: C, theme: th, fontId: fid, logo: lg } = look;
  const F = getFont(fid);
  const T = THEME[th];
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
    const inner = R * (lg ? HUB_LOGO + 0.05 : 0.2), outer = R * 0.9;
    const radial = outer - inner;
    const arcAt = Math.min(R * 0.62 * a, R * 0.9);
    // «Скорочений» рівень: дрібніший шрифт, текст обрізається по довжині радіуса.
    // Нижня межа — ~9 CSS-пікселів, щоб на маленьких колесах (режим «Кілька коліс») текст лишався читабельним.
    const font = Math.max(size * (level === 'short' ? 0.019 : 0.022), 9 * dpr, Math.min(size * 0.05, arcAt * 0.6));
    g.font = canvasFont(F, font);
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

  // Центр. З лого — більший і без точки: лого малюється поверх у draw(), нерухомо.
  const hub = R * (lg ? HUB_LOGO : HUB);
  g.save();
  g.beginPath(); g.arc(cx, cx, hub, 0, TAU);
  g.fillStyle = T.hub; g.shadowColor = T.hubStroke; g.shadowBlur = size * 0.03; g.fill();
  g.restore();
  g.beginPath(); g.arc(cx, cx, hub, 0, TAU); g.lineWidth = Math.max(2, size * 0.007); g.strokeStyle = T.hubStroke; g.stroke();
  if (!lg) { g.beginPath(); g.arc(cx, cx, R * 0.05, 0, TAU); g.fillStyle = T.rimStroke; g.fill(); }

}

export interface FrameOpts {
  rotation: number;
  count: number;
  /** Підсвітка сектору-переможця; pulse — прозорість заливки. */
  highlight: { index: number; pulse: number } | null;
  theme: ThemeName;
  pointer: PointerShape;
  logo: HTMLImageElement | null;
}

/** Кадр: повернуте колесо, підсвітка, лого й вказівник. */
export function drawWheelFrame(cv: HTMLCanvasElement, img: HTMLCanvasElement, size: number, o: FrameOpts): void {
  const g = cv.getContext('2d')!;
  const T = THEME[o.theme];
  g.clearRect(0, 0, size, size);
  const cx = size / 2;
  g.save(); g.translate(cx, cx); g.rotate(o.rotation);
  g.drawImage(img, -cx, -cx);
  const h = o.highlight;
  const n = o.count;
  if (h && n > 0) {
    const a = TAU / n, R = size * 0.44;
    const pulse = h.pulse;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, h.index * a - Math.PI / 2, (h.index + 1) * a - Math.PI / 2); g.closePath();
    g.fillStyle = `rgba(255,255,255,${pulse})`; g.fill();
    g.lineWidth = Math.max(2, size * 0.008); g.strokeStyle = '#ffffff';
    g.shadowColor = T.glow; g.shadowBlur = size * 0.04; g.stroke();
  }
  g.restore();

  // Лого в центрі (нерухоме, вписане в коло).
  const lg = o.logo;
  if (lg && lg.naturalWidth) {
    const r = size * 0.44 * HUB_LOGO * 0.92;
    const k = Math.max((2 * r) / lg.naturalWidth, (2 * r) / lg.naturalHeight);
    const w = lg.naturalWidth * k, h = lg.naturalHeight * k;
    g.save();
    g.beginPath(); g.arc(cx, cx, r, 0, TAU); g.clip();
    g.drawImage(lg, cx - w / 2, cx - h / 2, w, h);
    g.restore();
  }

  // Вказівник угорі (ФВ-29).
  const shape = o.pointer;
  g.save();
  pointerPath(g, shape, cx, size);
  g.fillStyle = T.pointer; g.shadowColor = T.glow; g.shadowBlur = size * 0.03; g.fill();
  g.restore();
  pointerPath(g, shape, cx, size);
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1.5, size * 0.004); g.strokeStyle = T.pointerStroke; g.stroke();
}

export interface StaticWheel { labels: string[]; colors: string[]; rotation: number; highlight: number | null }

/** Нерухоме колесо в заданому положенні — для відтворення картинки результату. */
export async function renderStaticWheel(w: StaticWheel, size: number, theme: ThemeName, fontId: string, pointer: PointerShape): Promise<HTMLCanvasElement> {
  await ensureFont(getFont(fontId));
  const off = document.createElement('canvas');
  off.width = off.height = size;
  renderWheelImage(off, size, { labels: w.labels, colors: w.colors, theme, fontId, logo: null }, 1);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  drawWheelFrame(cv, off, size, {
    rotation: w.rotation, count: w.labels.length, theme, pointer, logo: null,
    highlight: w.highlight === null ? null : { index: w.highlight, pulse: 0.22 },
  });
  return cv;
}
