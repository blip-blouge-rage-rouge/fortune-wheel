/**
 * Імпорт, експорт і посилання (ФВ-03, ФВ-31, ФВ-32).
 * Чиста логіка без DOM — покрита тестами.
 */
import Papa from 'papaparse';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { MAX_LABEL, MAX_SECTORS } from './wheel';

export type Table = string[][];

const cellToString = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).replace(/\s+/g, ' ').trim();
};

/** Приводить будь-яку таблицю (CSV, XLSX) до прямокутної таблиці рядків. */
export function normalizeTable(rows: readonly (readonly unknown[])[]): Table {
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  return rows
    .map((r) => Array.from({ length: width }, (_, i) => cellToString(r[i])))
    .filter((r) => r.some((c) => c !== ''));
}

/** Розбирає CSV (роздільник визначається автоматично: кома, крапка з комою, табуляція). */
export function tableFromCsv(text: string): Table {
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' });
  return normalizeTable(res.data);
}

const HEADER_WORDS = /^(ім['’ʼ]?я|імена|нік|нікнейм|учасник(и)?|піб|прізвище|name|names|nick(name)?|user(name)?|login|participant(s)?|коментар(і)?|comment(s)?|варіант(и)?|option(s)?|№|#|n|no|id)$/i;
const NAME_WORDS = /^(ім['’ʼ]?я|імена|нік|нікнейм|учасник(и)?|піб|прізвище|name|names|nick(name)?|user(name)?|login|participant(s)?)$/i;
const isNumeric = (v: string) => /^[\d\s.,%+-]+$/.test(v);
const clean = (v: string) => v.replace(/[@:]/g, '').trim();

/** Чи схожий перший рядок на заголовок: відоме слово або текст над числовим стовпцем. */
export function guessHeader(table: Table, col: number): boolean {
  if (table.length < 2) return false;
  const first = table[0]!;
  if (first.some((c) => HEADER_WORDS.test(clean(c)))) return true;
  const head = first[col] ?? '';
  const rest = table.slice(1).map((r) => r[col] ?? '').filter(Boolean);
  return head !== '' && !isNumeric(head) && rest.length > 0 && rest.every(isNumeric);
}

/**
 * Найімовірніший стовпець з іменами: багато непорожніх значень, не числа (№, суми),
 * бонус за заголовок на кшталт «Нік» / «Ім’я».
 */
export function guessColumn(table: Table): number {
  const width = table[0]?.length ?? 0;
  const body = table.length > 1 ? table.slice(1) : table;
  let best = 0, bestScore = -Infinity;
  for (let c = 0; c < width; c++) {
    const vals = body.map((r) => r[c] ?? '').filter(Boolean);
    const numeric = vals.length ? vals.filter(isNumeric).length / vals.length : 0;
    let score = vals.length * (numeric > 0.8 ? 0.2 : 1);
    if (NAME_WORDS.test(clean(table[0]?.[c] ?? ''))) score += vals.length;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

/** Значення стовпця як підписи секторів. */
export function columnValues(table: Table, col: number, hasHeader: boolean): string[] {
  return table
    .slice(hasHeader ? 1 : 0)
    .map((r) => (r[col] ?? '').slice(0, MAX_LABEL))
    .filter((v) => v !== '');
}

// ---------- Файл колеса (JSON) ----------

export const WHEEL_FORMAT = 'fortune-wheel';
export const WHEEL_FORMAT_VERSION = 1;

export interface WheelFileSector { label: string; color?: string }
export interface WheelFile {
  format: typeof WHEEL_FORMAT;
  version: number;
  exportedAt: string;
  sectors: WheelFileSector[];
  settings: {
    paletteId?: string; mode?: string; winners?: number; removeAfterWin?: boolean; durationSec?: number;
    multiOrder?: 'first' | 'last'; fontId?: string; pointer?: string; backgroundColor?: string;
  };
}

export function makeWheelFile(sectors: readonly WheelFileSector[], settings: WheelFile['settings'], now = new Date()): WheelFile {
  return {
    format: WHEEL_FORMAT,
    version: WHEEL_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    sectors: sectors.map((s) => (s.color ? { label: s.label, color: s.color } : { label: s.label })),
    settings,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

function cleanSectors(raw: unknown): WheelFileSector[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x): WheelFileSector | null => {
      if (typeof x === 'string') return { label: x.trim().slice(0, MAX_LABEL) };
      if (x && typeof x === 'object' && typeof (x as { label?: unknown }).label === 'string') {
        const o = x as { label: string; color?: unknown };
        const color = typeof o.color === 'string' && HEX.test(o.color) ? o.color : undefined;
        return { label: o.label.trim().slice(0, MAX_LABEL), ...(color ? { color } : {}) };
      }
      return null;
    })
    .filter((s): s is WheelFileSector => !!s && s.label !== '')
    .slice(0, MAX_SECTORS);
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: 'json' | 'format' | 'version' | 'empty' };

/** Перевіряє й очищає файл колеса. Невідомі поля ігноруються, кольори — лише #rrggbb. */
export function parseWheelFile(text: string): ParseResult<WheelFile> {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'json' }; }
  if (!data || typeof data !== 'object') return { ok: false, error: 'format' };
  const d = data as Record<string, unknown>;
  if (d.format !== WHEEL_FORMAT) return { ok: false, error: 'format' };
  if (typeof d.version !== 'number' || d.version > WHEEL_FORMAT_VERSION) return { ok: false, error: 'version' };
  const sectors = cleanSectors(d.sectors);
  if (sectors.length === 0) return { ok: false, error: 'empty' };
  const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as Record<string, unknown>;
  const settings: WheelFile['settings'] = {};
  if (typeof s.paletteId === 'string') settings.paletteId = s.paletteId;
  if (s.mode === 'classic' || s.mode === 'yesno' || s.mode === 'multi' || s.mode === 'teams') settings.mode = s.mode;
  if (typeof s.winners === 'number') settings.winners = Math.max(1, Math.min(MAX_SECTORS, Math.floor(s.winners)));
  if (typeof s.removeAfterWin === 'boolean') settings.removeAfterWin = s.removeAfterWin;
  if (typeof s.durationSec === 'number') settings.durationSec = Math.max(3, Math.min(20, Math.round(s.durationSec)));
  if (s.multiOrder === 'first' || s.multiOrder === 'last') settings.multiOrder = s.multiOrder;
  if (typeof s.fontId === 'string' && /^[a-z0-9-]{1,30}$/.test(s.fontId)) settings.fontId = s.fontId;
  if (typeof s.pointer === 'string' && ['triangle', 'arrow', 'pin', 'needle', 'gem'].includes(s.pointer)) settings.pointer = s.pointer;
  if (typeof s.backgroundColor === 'string' && HEX.test(s.backgroundColor)) settings.backgroundColor = s.backgroundColor;
  return { ok: true, value: { format: WHEEL_FORMAT, version: d.version, exportedAt: String(d.exportedAt ?? ''), sectors, settings } };
}

// ---------- Посилання на колесо ----------

export interface SharePayload { sectors: WheelFileSector[]; paletteId?: string }

/** Кодує колесо в компактний рядок для #w=… у посиланні. */
export function encodeShare(p: SharePayload): string {
  const compact: { v: 1; s: string[]; c?: (string | 0)[]; p?: string } = { v: 1, s: p.sectors.map((x) => x.label) };
  if (p.sectors.some((x) => x.color)) compact.c = p.sectors.map((x) => x.color ?? 0);
  if (p.paletteId) compact.p = p.paletteId;
  return compressToEncodedURIComponent(JSON.stringify(compact));
}

export function decodeShare(code: string): SharePayload | null {
  try {
    const json = decompressFromEncodedURIComponent(code);
    if (!json) return null;
    const d = JSON.parse(json) as { v?: unknown; s?: unknown; c?: unknown; p?: unknown };
    if (d.v !== 1 || !Array.isArray(d.s)) return null;
    const colors = Array.isArray(d.c) ? d.c : [];
    const sectors = cleanSectors(d.s.map((label, i) => ({ label, color: colors[i] || undefined })));
    if (sectors.length === 0) return null;
    return { sectors, ...(typeof d.p === 'string' ? { paletteId: d.p } : {}) };
  } catch {
    return null;
  }
}

/** Повне посилання на колесо для поточної адреси сайту. */
export function shareUrl(base: string, p: SharePayload): string {
  const u = new URL(base);
  u.hash = `w=${encodeShare(p)}`;
  return u.toString();
}

/** Витягує код колеса з location.hash, якщо він є. */
export function shareCodeFromHash(hash: string): string | null {
  const m = /^#?w=(.+)$/.exec(hash);
  return m ? m[1]! : null;
}
