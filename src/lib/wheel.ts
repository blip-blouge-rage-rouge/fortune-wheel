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

/**
 * Стилі обертань у серії: проміжні швидкі, останні intrigueLast — з повною інтригою (ФВ-50).
 */
export function seriesStyles(spins: number, intrigueLast = 1): ('fast' | 'intrigue')[] {
  return Array.from({ length: spins }, (_, i) => (i >= spins - intrigueLast ? 'intrigue' : 'fast'));
}

/**
 * Варіант серії «Кілька переможців» (ФВ-20, ред. 1.3):
 *  - first — «Перший обраний — переміг»: 1-ше обертання дає 1 місце, 2-ге — 2 місце…;
 *  - last  — «До останнього»: сектори вибувають по одному, хто лишився — 1 місце,
 *            хто вибув останнім — 2 місце, хто вибув першим — останнє місце.
 */
export type MultiOrder = 'first' | 'last';

export interface SeriesPlan {
  /** Скільки місць буде розподілено. */
  places: number;
  /** Скільки обертань з анімацією. */
  animated: number;
  /** Чи визначається останнє місце без обертання (лишився один сектор). */
  autoLast: boolean;
  styles: ('fast' | 'intrigue')[];
}

export function planSeries(order: MultiOrder, sectorCount: number, winners: number): SeriesPlan {
  if (order === 'last') {
    const animated = Math.max(0, sectorCount - 1);
    // Інтрига — у двох останніх вибуваннях: за 3-тє місце і фінал.
    return { places: sectorCount, animated, autoLast: true, styles: seriesStyles(animated, Math.min(2, animated)) };
  }
  const places = clampWinners(winners, sectorCount);
  // Якщо розподіляються всі сектори, останній дістається без обертання — крутити колесо з одним сектором немає сенсу.
  const autoLast = places === sectorCount && sectorCount > 1;
  const animated = autoLast ? places - 1 : places;
  return { places, animated, autoLast, styles: seriesStyles(animated) };
}

/** Таблиця місць для «До останнього»: переможець — той, хто лишився; далі — у зворотному порядку вибування. */
export function rankElimination<T>(eliminated: readonly T[], champion: T): T[] {
  return [champion, ...eliminated.slice().reverse()];
}

/**
 * «Прискорити»: усі проміжні (швидкі) обертання, що лишилися, вкладаються приблизно в TURBO_TOTAL_MS.
 * Фінальні обертання з інтригою не прискорюються.
 */
export const TURBO_TOTAL_MS = 5000;
export function turboTiming(remainingFast: number): { spinMs: number; pauseMs: number } {
  const per = TURBO_TOTAL_MS / Math.max(1, remainingFast);
  return { spinMs: Math.round(Math.max(60, Math.min(1500, per * 0.8))), pauseMs: Math.round(Math.max(20, Math.min(400, per * 0.2))) };
}

/** Тривалість проміжного обертання серії, мс. */
export const FAST_SPIN_MS = 2500;

/** Обмежує кількість переможців серії доступними секторами. */
export function clampWinners(requested: number, sectorCount: number): number {
  return Math.max(1, Math.min(Math.floor(requested) || 1, sectorCount));
}
