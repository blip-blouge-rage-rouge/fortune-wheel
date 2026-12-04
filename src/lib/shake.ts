/**
 * Розпізнавання струшування телефона (ФВ-12).
 * Дивимося на різницю прискорення між сусідніми вимірами: сила тяжіння при цьому скорочується,
 * тож неважливо, чи датчик її враховує (Telegram) чи ні. Струшування — кілька різких ривків
 * поспіль за короткий час; після спрацювання — пауза, щоб одне струшування не запускало двічі.
 */

export type ShakeSensitivity = 'low' | 'medium' | 'high';

/** Поріг ривка, м/с²: що вища чутливість, то слабшого струшування досить. */
export const SHAKE_THRESHOLD: Record<ShakeSensitivity, number> = { high: 9, medium: 14, low: 20 };
const WINDOW_MS = 700;
const HITS = 3;
const COOLDOWN_MS = 1500;

export class ShakeDetector {
  private last: { x: number; y: number; z: number } | null = null;
  private hits: number[] = [];
  private lastFire = -Infinity;
  constructor(private threshold: number) {}

  setThreshold(t: number) { this.threshold = t; }

  /** Новий вимір; повертає true, якщо щойно розпізнано струшування. */
  feed(x: number, y: number, z: number, t: number): boolean {
    if (![x, y, z].every(Number.isFinite)) return false;
    const prev = this.last;
    this.last = { x, y, z };
    if (!prev) return false;
    const jerk = Math.hypot(x - prev.x, y - prev.y, z - prev.z);
    if (jerk < this.threshold) return false;
    this.hits = this.hits.filter((h) => t - h <= WINDOW_MS);
    this.hits.push(t);
    if (this.hits.length >= HITS && t - this.lastFire >= COOLDOWN_MS) {
      this.lastFire = t;
      this.hits = [];
      return true;
    }
    return false;
  }
}
