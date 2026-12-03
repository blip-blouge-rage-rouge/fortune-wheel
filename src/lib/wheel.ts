/** Чиста логіка секторів, серій і відображення (ФВ-01, 02, 08, 10, 20, 49, 50). */

export const MAX_SECTORS = 100;
export const MAX_LABEL = 60;

export interface Sector {
  id: string;
  label: string;
  /** Власний колір (hex). Якщо немає — береться з палітри. */
  color?: string;
}

/** Розбирає вставлений список: кожен непорожній рядок — сектор (ФВ-02). */
export function parseList(text: string, opts: { dedupe?: boolean } = {}): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => l.slice(0, MAX_LABEL));
  if (!opts.dedupe) return lines;
  const seen = new Set<string>();
  return lines.filter((l) => {
    const k = l.toLocaleLowerCase('uk');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Додає мітки з урахуванням ліміту 100 (ФВ-08). Повертає, скільки не вмістилося. */
export function addWithLimit(existing: Sector[], labels: string[], makeId: () => string): { sectors: Sector[]; rejected: number } {
  const room = Math.max(0, MAX_SECTORS - existing.length);
  const accepted = labels.slice(0, room).map((label) => ({ id: makeId(), label }));
  return { sectors: [...existing, ...accepted], rejected: labels.length - accepted.length };
}

/** Рівень підписів залежно від кількості секторів (ФВ-49). */
export type LabelLevel = 'full' | 'short' | 'none';
export function labelLevel(count: number): LabelLevel {
  if (count <= 30) return 'full';
  if (count <= 60) return 'short';
  return 'none';
}

/** Стилі обертань у серії: проміжні швидкі, фінальне — з інтригою (ФВ-50). */
export function seriesStyles(winners: number): ('fast' | 'intrigue')[] {
  return Array.from({ length: winners }, (_, i) => (i === winners - 1 ? 'intrigue' : 'fast'));
}

/** Тривалість проміжного обертання серії, мс. */
export const FAST_SPIN_MS = 2500;

/** Обмежує кількість переможців серії доступними секторами. */
export function clampWinners(requested: number, sectorCount: number): number {
  return Math.max(1, Math.min(Math.floor(requested) || 1, sectorCount));
}
