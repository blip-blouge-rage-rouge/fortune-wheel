/** Зображення з результатом для допису (1080×1350) і сторіс (1080×1920) — ФВ-34. */
import type { ThemeName } from './palettes';
import { canvasFont, type FontDef } from './fonts';

export type ImageKind = 'post' | 'story';

interface Opts {
  wheel: HTMLCanvasElement;
  theme: ThemeName;
  kind: ImageKind;
  appName: string;
  kicker: string;
  /** Результати за місцями: [1 місце, 2 місце, …]. */
  winners: string[];
  /** Підпис «1 місце» над переможцем (для серій). */
  firstPlace?: string;
  footer: string;
  /** Шрифт колеса для імен (ФВ-28). */
  font?: FontDef;
  /** Власний фон: колір або зображення (ФВ-27). */
  background?: string;
  backgroundImage?: string;
}

/**
 * Розкладка таблиці місць (2-ге місце і далі): кількість стовпців і висота рядка
 * так, щоб уміщалися всі місця (до 100), а колесо — лише якщо лишається місце.
 */
export function placesLayout(rest: number, availH: number, headerH: number, maxWheel: number) {
  const cols = rest <= 6 ? 1 : rest <= 20 ? 2 : rest <= 45 ? 3 : 4;
  const rows = Math.max(1, Math.ceil(rest / cols));
  const idealLine = cols === 1 ? 58 : cols === 2 ? 50 : cols === 3 ? 42 : 36;
  const listH = rest ? rows * idealLine : 0;
  const wheelSpace = availH - headerH - listH - 40;
  // Для великих таблиць колесо не малюємо: читабельність місць важливіша.
  const wheelSize = rest <= 20 && wheelSpace >= 340 ? Math.min(maxWheel, wheelSpace) : 0;
  const lineH = wheelSize ? idealLine : Math.min(idealLine * 1.5, (availH - headerH - 20) / rows);
  return { cols, rows, lineH, wheelSize };
}

const COLORS = {
  dark: { bg: '#0b0614', title: '#c084fc', kicker: '#b9a7da', text: '#ffffff', glow: '#d946ef', foot: '#b9a7da' },
  light: { bg: '#f6f3fc', title: '#7c3aed', kicker: '#5b4b75', text: '#1e1033', glow: 'rgba(124,58,237,0.35)', foot: '#5b4b75' },
} as const;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

type FontFn = (px: number, weight?: number) => string;
const defaultFont: FontFn = (px, weight = 800) => `${weight} ${px}px ${FONT}`;

function fitFont(g: CanvasRenderingContext2D, text: string, maxW: number, start: number, min: number, weight = 800, ff: FontFn = defaultFont): { size: number; text: string } {
  let size = start;
  for (; size > min; size -= 2) {
    g.font = ff(size, weight);
    if (g.measureText(text).width <= maxW) return { size, text };
  }
  g.font = ff(min, weight);
  let t = text;
  while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return { size: min, text: t === text ? t : t + '…' };
}

const MEDAL = { 2: '#cbd5e1', 3: '#e0a36b' } as const;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

export async function drawResultImage(o: Opts): Promise<HTMLCanvasElement> {
  const W = 1080, H = o.kind === 'post' ? 1350 : 1920;
  const C = COLORS[o.theme];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = o.background ?? C.bg; g.fillRect(0, 0, W, H);
  if (o.backgroundImage) {
    try {
      const img = await loadImage(o.backgroundImage);
      const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      g.drawImage(img, (W - img.naturalWidth * k) / 2, (H - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
      g.fillStyle = o.theme === 'dark' ? 'rgba(11,6,20,0.62)' : 'rgba(246,243,252,0.62)';
      g.fillRect(0, 0, W, H);
    } catch { /* без фонового зображення */ }
  }
  const nameFont = (px: number, w?: number) => (o.font ? canvasFont(o.font, px, w && o.font.weight === 400 ? 400 : w) : `${w ?? 800} ${px}px ${FONT}`);
  // Решта тексту картинки — тим самим шрифтом (звичайна вага, якщо шрифт її має).
  const uiFont = (px: number, w: number) => (o.font ? canvasFont(o.font, px, o.font.weight === 400 ? 400 : w >= 600 ? 700 : 400) : `${w} ${px}px ${FONT}`);

  const story = o.kind === 'story';
  const titleY = story ? 200 : 80;
  const footerY = H - (story ? 140 : 44);
  const top = titleY + 50, bottom = footerY - 40;
  const rest = o.winners.slice(1);
  const multi = o.winners.length > 1;

  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = C.title; g.font = uiFont(44, 700);
  g.fillText(o.appName, W / 2, titleY);

  const headerH = multi ? 210 : 230;
  const L = placesLayout(rest.length, bottom - top, headerH, story ? 840 : 680);
  let y = top;
  if (L.wheelSize) {
    g.drawImage(o.wheel, (W - L.wheelSize) / 2, y, L.wheelSize, L.wheelSize);
    y += L.wheelSize + 40;
  } else {
    y += 10;
  }

  // Заголовок і переможець.
  g.fillStyle = C.kicker; g.font = uiFont(36, 600);
  g.fillText(o.kicker.toUpperCase(), W / 2, y + 18);
  y += 60;
  if (multi && o.firstPlace) {
    g.fillStyle = o.theme === 'dark' ? '#facc15' : '#a16207'; g.font = uiFont(30, 800);
    g.fillText(o.firstPlace.toUpperCase(), W / 2, y + 6);
    y += 36;
  }
  g.save();
  g.fillStyle = C.text;
  if (o.theme === 'dark') { g.shadowColor = C.glow; g.shadowBlur = 28; }
  const champ = fitFont(g, o.winners[0] ?? '', W - 120, multi ? 84 : (story ? 110 : 96), 40, 800, nameFont);
  g.font = nameFont(champ.size, 800);
  g.fillText(champ.text, W / 2, y + champ.size / 2);
  g.restore();
  y += (multi ? 84 : 110) + 26;

  // Таблиця місць 2…n у кілька стовпців.
  if (rest.length) {
    const colW = (W - 120) / L.cols;
    const font = Math.max(18, Math.min(40, Math.round(L.lineH * 0.6)));
    g.textAlign = 'left';
    rest.forEach((name, k) => {
      const place = k + 2;
      const col = Math.floor(k / L.rows), row = k % L.rows;
      const x = 60 + col * colW, cy = y + row * L.lineH + L.lineH / 2;
      const num = `${place}.`;
      g.font = uiFont(font, 800);
      g.fillStyle = (MEDAL as Record<number, string>)[place] ?? C.kicker;
      g.fillText(num, x, cy);
      const numW = g.measureText('100.').width + font * 0.35;
      const f = fitFont(g, name, colW - numW - 14, font, Math.max(14, font - 6), 600, nameFont);
      g.font = nameFont(f.size, 600);
      g.fillStyle = C.text;
      g.fillText(f.text, x + numW, cy);
    });
    g.textAlign = 'center';
  }

  g.fillStyle = C.foot; g.font = uiFont(28, 400);
  g.fillText(o.footer, W / 2, footerY);
  return cv;
}

export const toPng = (cv: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));

/** Ділиться файлом через системне меню (телефон) або завантажує його. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded' | 'aborted'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  if (coarse && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'aborted'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
