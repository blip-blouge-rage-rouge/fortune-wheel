/**
 * Посилання на картинку результату (#img=…).
 *
 * У Telegram на iPhone зберегти картинку з Mini App не можна: немає ні завантажень,
 * ні меню довгого натискання. Тому застосунок відкриває в зовнішньому браузері посилання,
 * у якому закодовано все потрібне для картинки (тексти, сектори, положення коліс),
 * і сайт малює її заново — там її можна зберегти звичайним способом.
 * Лого й фонове фото в посилання не потрапляють (вони великі й лежать лише на пристрої).
 */
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { ImageKind } from './resultImage';
import type { ThemeName } from './palettes';
import type { StaticWheel } from './wheelDraw';
import type { PointerShape } from '../store';

export interface ResultSnapshot {
  kind: ImageKind;
  theme: ThemeName;
  lang: 'uk' | 'en';
  fontId: string;
  pointer: PointerShape;
  background?: string;
  appName: string;
  kicker: string;
  winners: string[];
  firstPlace?: string;
  footer: string;
  teams?: { name: string; color: string; members: string[] }[];
  pairs?: { name: string; value: string }[];
  /** [0] — основне колесо; для «Кількох коліс» — усі колеса. */
  wheels: StaticWheel[];
}

const POINTERS: readonly PointerShape[] = ['triangle', 'arrow', 'pin', 'needle', 'gem'];
const COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/deg-]+\))$/i;
const MAX_TEXT = 200;

const str = (v: unknown, max = MAX_TEXT): string | null => (typeof v === 'string' ? v.slice(0, max) : null);
const color = (v: unknown): string | null => (typeof v === 'string' && v.length <= 40 && COLOR.test(v) ? v : null);
const strArr = (v: unknown, maxLen: number): string[] | null =>
  Array.isArray(v) && v.length <= maxLen && v.every((x) => typeof x === 'string') ? (v as string[]).map((x) => x.slice(0, MAX_TEXT)) : null;

export function encodeResult(s: ResultSnapshot): string {
  return compressToEncodedURIComponent(JSON.stringify({ v: 1, ...s }));
}

/** Розбирає й перевіряє дані з посилання. Будь-що підозріле — null. */
export function decodeResult(code: string): ResultSnapshot | null {
  try {
    const json = decompressFromEncodedURIComponent(code);
    if (!json) return null;
    const d = JSON.parse(json) as Record<string, unknown>;
    if (d.v !== 1) return null;
    const kind = d.kind === 'post' || d.kind === 'story' ? d.kind : null;
    const theme = d.theme === 'dark' || d.theme === 'light' ? d.theme : null;
    const lang = d.lang === 'uk' || d.lang === 'en' ? d.lang : null;
    const pointer = POINTERS.includes(d.pointer as PointerShape) ? (d.pointer as PointerShape) : 'triangle';
    const fontId = str(d.fontId, 40) ?? 'system';
    const appName = str(d.appName), kicker = str(d.kicker), footer = str(d.footer);
    const winners = strArr(d.winners, 100);
    if (!kind || !theme || !lang || appName === null || kicker === null || footer === null || !winners) return null;
    if (!Array.isArray(d.wheels) || d.wheels.length < 1 || d.wheels.length > 4) return null;
    const wheels: StaticWheel[] = [];
    for (const w of d.wheels as Record<string, unknown>[]) {
      const labels = strArr(w?.labels, 100);
      const colors = Array.isArray(w?.colors) ? (w.colors as unknown[]).map(color) : null;
      if (!labels || !colors || colors.length !== labels.length || colors.some((c) => c === null)) return null;
      const rotation = typeof w.rotation === 'number' && Number.isFinite(w.rotation) ? w.rotation : 0;
      const h = w.highlight;
      const highlight = typeof h === 'number' && Number.isInteger(h) && h >= 0 && h < labels.length ? h : null;
      wheels.push({ labels, colors: colors as string[], rotation, highlight });
    }
    const out: ResultSnapshot = { kind, theme, lang, fontId, pointer, appName, kicker, winners, footer, wheels };
    const bg = color(d.background);
    if (bg) out.background = bg;
    const fp = str(d.firstPlace);
    if (fp !== null) out.firstPlace = fp;
    if (Array.isArray(d.teams) && d.teams.length <= 10) {
      const teams = (d.teams as Record<string, unknown>[]).map((t) => ({ name: str(t?.name), color: color(t?.color), members: strArr(t?.members, 100) }));
      if (teams.every((t) => t.name !== null && t.color && t.members)) out.teams = teams as ResultSnapshot['teams'];
    }
    if (Array.isArray(d.pairs) && d.pairs.length <= 4) {
      const pairs = (d.pairs as Record<string, unknown>[]).map((p) => ({ name: str(p?.name), value: str(p?.value) }));
      if (pairs.every((p) => p.name !== null && p.value !== null)) out.pairs = pairs as ResultSnapshot['pairs'];
    }
    return out;
  } catch {
    return null;
  }
}

export function resultUrl(base: string, s: ResultSnapshot): string {
  const u = new URL(base);
  u.hash = `img=${encodeResult(s)}`;
  return u.toString();
}

export function resultCodeFromHash(hash: string): string | null {
  const m = /^#?img=(.+)$/.exec(hash);
  return m ? m[1]! : null;
}
