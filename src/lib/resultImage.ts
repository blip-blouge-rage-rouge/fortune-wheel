/** Зображення з результатом для допису (1080×1350) і сторіс (1080×1920) — ФВ-34. */
import type { ThemeName } from './palettes';

export type ImageKind = 'post' | 'story';

interface Opts {
  wheel: HTMLCanvasElement;
  theme: ThemeName;
  kind: ImageKind;
  appName: string;
  kicker: string;
  winners: string[];
  footer: string;
}

const COLORS = {
  dark: { bg: '#0b0614', title: '#c084fc', kicker: '#b9a7da', text: '#ffffff', glow: '#d946ef', foot: '#b9a7da' },
  light: { bg: '#f6f3fc', title: '#7c3aed', kicker: '#5b4b75', text: '#1e1033', glow: 'rgba(124,58,237,0.35)', foot: '#5b4b75' },
} as const;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function fitFont(g: CanvasRenderingContext2D, text: string, maxW: number, start: number, min: number, weight = 800): { size: number; text: string } {
  let size = start;
  for (; size > min; size -= 2) {
    g.font = `${weight} ${size}px ${FONT}`;
    if (g.measureText(text).width <= maxW) return { size, text };
  }
  g.font = `${weight} ${min}px ${FONT}`;
  let t = text;
  while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return { size: min, text: t === text ? t : t + '…' };
}

export function drawResultImage(o: Opts): HTMLCanvasElement {
  const W = 1080, H = o.kind === 'post' ? 1350 : 1920;
  const C = COLORS[o.theme];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);

  const story = o.kind === 'story';
  const titleY = story ? 230 : 96;
  const wheelSize = story ? 900 : 740;
  const wheelTop = story ? 300 : 140;
  const multi = o.winners.length > 1;

  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = C.title; g.font = `700 44px ${FONT}`;
  g.fillText(o.appName, W / 2, titleY);

  g.drawImage(o.wheel, (W - wheelSize) / 2, wheelTop, wheelSize, wheelSize);

  let y = wheelTop + wheelSize + (story ? 90 : 60);
  g.fillStyle = C.kicker; g.font = `600 38px ${FONT}`;
  g.fillText(o.kicker.toUpperCase(), W / 2, y);
  y += story ? 110 : 90;

  g.save();
  g.fillStyle = C.text;
  if (o.theme === 'dark') { g.shadowColor = C.glow; g.shadowBlur = 28; }
  if (!multi) {
    const f = fitFont(g, o.winners[0] ?? '', W - 120, story ? 110 : 96, 44);
    g.font = `800 ${f.size}px ${FONT}`;
    g.fillText(f.text, W / 2, y);
  } else {
    const maxLines = story ? 8 : 4;
    const shown = o.winners.slice(0, maxLines);
    const rest = o.winners.length - shown.length;
    const lineH = story ? 76 : 62;
    shown.forEach((w, i) => {
      const f = fitFont(g, `${i + 1}. ${w}`, W - 140, story ? 60 : 50, 32, 700);
      g.font = `700 ${f.size}px ${FONT}`;
      g.fillText(f.text, W / 2, y + i * lineH);
    });
    if (rest > 0) { g.font = `600 36px ${FONT}`; g.fillText(`+${rest}`, W / 2, y + shown.length * lineH); }
  }
  g.restore();

  g.fillStyle = C.foot; g.font = `500 28px ${FONT}`;
  g.fillText(o.footer, W / 2, H - (story ? 150 : 50));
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
