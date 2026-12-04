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
  /** Поділ на команди (ФВ-22): склади й кольори команд. */
  teams?: { name: string; color: string; members: string[] }[];
  /** «Кілька коліс» (ФВ-23): результат кожного колеса і їхні зображення. */
  pairs?: { name: string; value: string }[];
  wheels?: HTMLCanvasElement[];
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

  if (o.pairs) {
    const n = o.pairs.length;
    // Колеса — сіткою 2×N згори, нижче — результат кожного.
    const listH = n * (story ? 130 : 110);
    const ws = o.wheels ?? [];
    const cols = 2, rows = Math.ceil(ws.length / cols);
    const gap = 24;
    const availW = W - 120;
    const cell = Math.min((availW - gap) / cols, (bottom - top - listH - 80 - gap * (rows - 1)) / Math.max(1, rows));
    let y = top;
    if (ws.length && cell >= 160) {
      ws.forEach((c, i) => {
        const r = Math.floor(i / cols), col = i % cols;
        const rowCount = Math.min(cols, ws.length - r * cols);
        const x0 = (W - (rowCount * cell + (rowCount - 1) * gap)) / 2;
        g.drawImage(c, x0 + col * (cell + gap), y + r * (cell + gap), cell, cell);
      });
      y += rows * cell + (rows - 1) * gap + 30;
    }
    g.fillStyle = C.kicker; g.font = uiFont(36, 600);
    g.fillText(o.kicker.toUpperCase(), W / 2, y + 20);
    y += 70;
    const rowH = Math.min(story ? 130 : 110, (bottom - y) / n);
    o.pairs.forEach((p, i) => {
      const cy = y + i * rowH;
      g.fillStyle = C.kicker; g.font = uiFont(Math.round(rowH * 0.24), 600);
      g.fillText(p.name, W / 2, cy + rowH * 0.22);
      g.save(); g.fillStyle = C.text;
      if (o.theme === 'dark') { g.shadowColor = C.glow; g.shadowBlur = 20; }
      const f = fitFont(g, p.value, W - 120, Math.round(rowH * 0.48), 24, 800, nameFont);
      g.font = nameFont(f.size, 800);
      g.fillText(f.text, W / 2, cy + rowH * 0.62);
      g.restore();
    });
    g.fillStyle = C.foot; g.font = uiFont(28, 400);
    g.fillText(o.footer, W / 2, footerY);
    return cv;
  }

  if (o.teams) {
    drawTeams(g, o.teams, { W, top: top - 10, bottom, kicker: o.kicker, C, uiFont, nameFont, wheel: o.wheel, maxWheel: story ? 820 : 620 });
    g.textAlign = 'center';
    g.fillStyle = C.foot; g.font = uiFont(28, 400);
    g.fillText(o.footer, W / 2, footerY);
    return cv;
  }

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

/** Сітка команд: заголовок команди її кольором, нижче — учасники. Розмір шрифту під найбільшу команду. */
function drawTeams(
  g: CanvasRenderingContext2D,
  teams: { name: string; color: string; members: string[] }[],
  o: { W: number; top: number; bottom: number; kicker: string; C: { kicker: string; text: string }; uiFont: (px: number, w: number) => string; nameFont: (px: number, w?: number) => string; wheel: HTMLCanvasElement; maxWheel: number },
) {
  const k = teams.length;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // Якщо команд і учасників небагато — зверху колесо, як в інших режимах.
  const cols0 = k <= 2 ? 2 : k === 3 ? 3 : k <= 4 ? 2 : 3;
  const rows0 = Math.ceil(k / cols0);
  const maxM = Math.max(1, ...teams.map((t) => t.members.length));
  const gridNeed = rows0 * (100 + maxM * 56) + 24 * (rows0 - 1);
  const free = o.bottom - o.top - 90 - gridNeed;
  if (free >= 400) {
    const ws = Math.min(o.maxWheel, free - 64);
    g.drawImage(o.wheel, (o.W - ws) / 2, o.top + 24, ws, ws);
    o = { ...o, top: o.top + 24 + ws + 30 };
  }
  g.fillStyle = o.C.kicker; g.font = o.uiFont(36, 600);
  g.fillText(o.kicker.toUpperCase(), o.W / 2, o.top + 20);
  const cols = k <= 2 ? 2 : k === 3 ? 3 : k <= 4 ? 2 : 3;
  const rows = Math.ceil(k / cols);
  const gap = 24, left = 50;
  const areaTop = o.top + 70;
  const cellW = (o.W - left * 2 - gap * (cols - 1)) / cols;
  const maxCellH = (o.bottom - areaTop - gap * (rows - 1)) / rows;
  const maxMembers = Math.max(1, ...teams.map((t) => t.members.length));
  const lineH = Math.max(20, Math.min(56, (maxCellH - 100) / maxMembers));
  const font = Math.max(14, Math.min(40, Math.round(lineH * 0.68)));
  // Рамки — під вміст найбільшої команди, сітка — по центру вільного місця.
  const cellH = Math.min(maxCellH, 100 + maxMembers * lineH);
  const gridTop = areaTop + Math.max(0, (o.bottom - areaTop - (rows * cellH + gap * (rows - 1))) / 2);
  teams.forEach((team, i) => {
    const x = left + (i % cols) * (cellW + gap);
    const y = gridTop + Math.floor(i / cols) * (cellH + gap);
    g.save();
    g.lineWidth = 4; g.strokeStyle = team.color;
    g.beginPath(); g.roundRect(x, y, cellW, cellH, 24); g.stroke();
    g.restore();
    g.textAlign = 'left';
    g.fillStyle = team.color;
    const head = fitFont(g, `${team.name} · ${team.members.length}`, cellW - 40, 40, 22, 800, (px, w) => o.uiFont(px, w ?? 800));
    g.font = o.uiFont(head.size, 800);
    g.fillText(head.text, x + 20, y + 40);
    g.fillStyle = o.C.text;
    team.members.forEach((m, j) => {
      const f = fitFont(g, m, cellW - 40, font, Math.max(12, font - 6), 600, o.nameFont);
      g.font = o.nameFont(f.size, 600);
      g.fillText(f.text, x + 20, y + 80 + j * lineH + lineH / 2);
    });
  });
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
