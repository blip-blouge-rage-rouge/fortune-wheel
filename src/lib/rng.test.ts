import { describe, expect, it } from 'vitest';
import { randomInt, randomId, shuffle, type RandomSource } from './rng';

/** Детермінований xorshift32 — для відтворюваних статистичних тестів алгоритму. */
function seeded(seed: number): RandomSource {
  let s = seed >>> 0 || 1;
  return (out) => {
    for (let i = 0; i < out.length; i++) {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      out[i] = s;
    }
  };
}

function chiSquare(n: number, trials: number, source?: RandomSource): number {
  const counts = new Array<number>(n).fill(0);
  for (let i = 0; i < trials; i++) counts[randomInt(n, source)]!++;
  const expected = trials / n;
  return counts.reduce((acc, c) => acc + (c - expected) ** 2 / expected, 0);
}

describe('randomInt', () => {
  it('повертає значення лише в межах 0..n-1', () => {
    for (const n of [1, 2, 3, 7, 10, 98, 100]) {
      for (let i = 0; i < 2000; i++) {
        const v = randomInt(n);
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(n);
      }
    }
  });

  it('відкидає значення з «хвоста», що дає зміщення', () => {
    // Для n = 3: limit = 2^32 - (2^32 mod 3) = 4294967295. Значення 4294967295 має бути відкинуте.
    const seq = [0xffffffff, 0xffffffff, 4];
    let i = 0;
    const src: RandomSource = (out) => { out[0] = seq[i++]!; };
    expect(randomInt(3, src)).toBe(4 % 3);
    expect(i).toBe(3);
  });

  it('кидає помилку для некоректного n', () => {
    expect(() => randomInt(0)).toThrow();
    expect(() => randomInt(2.5)).toThrow();
  });

  // П-05: 100 000 симуляцій для 10 секторів, критерій χ² з 9 ступенями свободи.
  it('П-05: рівномірність, відтворюваний генератор (p > 0,01 ⇔ χ² < 21,67)', () => {
    expect(chiSquare(10, 100_000, seeded(20261203))).toBeLessThan(21.67);
  });

  it('П-05: рівномірність на crypto.getRandomValues (p > 0,001 ⇔ χ² < 27,88)', () => {
    expect(chiSquare(10, 100_000)).toBeLessThan(27.88);
  });
});

describe('інші утиліти', () => {
  it('randomId дає hex потрібної довжини', () => {
    expect(randomId(6)).toMatch(/^[0-9a-f]{12}$/);
  });
  it('shuffle зберігає всі елементи', () => {
    const src = Array.from({ length: 50 }, (_, i) => i);
    expect(shuffle(src).sort((a, b) => a - b)).toEqual(src);
  });
});
