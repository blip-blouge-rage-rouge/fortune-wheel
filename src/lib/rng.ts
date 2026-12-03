/**
 * Криптографічно стійкий генератор випадкових чисел (ФВ-09, ФВ-42).
 * Використовує crypto.getRandomValues і метод відкидання, щоб уникнути зміщення
 * через залишок від ділення: кожне значення 0..n-1 має рівно однакову ймовірність.
 */

export type RandomSource = (out: Uint32Array<ArrayBuffer>) => void;

const cryptoSource: RandomSource = (out) => {
  globalThis.crypto.getRandomValues(out);
};

const RANGE = 0x1_0000_0000; // 2^32

/** Рівномірне ціле від 0 до n-1 включно. */
export function randomInt(n: number, source: RandomSource = cryptoSource): number {
  if (!Number.isInteger(n) || n <= 0) throw new RangeError(`randomInt: n має бути додатним цілим, отримано ${n}`);
  if (n === 1) return 0;
  // Найбільше кратне n, що не перевищує 2^32; значення від нього й вище відкидаємо.
  const limit = RANGE - (RANGE % n);
  const buf = new Uint32Array(1);
  for (;;) {
    source(buf);
    const x = buf[0]!;
    if (x < limit) return x % n;
  }
}

/** Рівномірне дробове число в [0, 1). */
export function randomFloat(source: RandomSource = cryptoSource): number {
  const buf = new Uint32Array(2);
  source(buf);
  // 53 біти випадковості
  return ((buf[0]! >>> 5) * 67108864 + (buf[1]! >>> 6)) / 9007199254740992;
}

/** Випадковий ідентифікатор обертання (hex). */
export function randomId(bytes = 6, source: RandomSource = cryptoSource): string {
  const buf = new Uint32Array(Math.ceil(bytes / 4));
  source(buf);
  return Array.from(buf, (v) => v.toString(16).padStart(8, '0')).join('').slice(0, bytes * 2);
}

/** Перемішування Фішера–Єйтса на тому ж генераторі. */
export function shuffle<T>(items: readonly T[], source: RandomSource = cryptoSource): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, source);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
