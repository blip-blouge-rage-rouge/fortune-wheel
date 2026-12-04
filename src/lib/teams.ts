/**
 * Поділ на команди (ФВ-22). Розмір команд відрізняється не більше ніж на 1.
 * Обидва способи (обертаннями й миттєво) використовують той самий генератор (rng.ts).
 */
import { randomInt, shuffle, type RandomSource } from './rng';

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 10;

/** Скільки команд реально можна зробити з n учасників. */
export function clampTeams(k: number, n: number): number {
  return Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, Math.floor(k) || MIN_TEAMS, Math.max(MIN_TEAMS, n)));
}

/** Розміри команд: перші n mod k команд на одного більші. */
export function teamSizes(n: number, k: number): number[] {
  return Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
}

/** Номер команди для i-го обраного учасника (по колу: 1, 2, …, k, 1, 2, …). */
export const teamOfPick = (i: number, k: number) => i % k;

/** Миттєвий розподіл: перемішування Фішера–Єйтса і роздача по колу. */
export function assignInstant<T>(items: readonly T[], k: number, source?: RandomSource): T[][] {
  const teams: T[][] = Array.from({ length: k }, () => []);
  shuffle(items, source).forEach((x, i) => teams[teamOfPick(i, k)]!.push(x));
  return teams;
}

/**
 * Розподіл обертаннями: на кожному кроці колесо обирає випадкового учасника з тих, хто лишився,
 * і він іде в наступну команду по колу. Повертає порядок вибору (індекси в початковому списку).
 */
export function pickOrder(n: number, source?: RandomSource): number[] {
  const pool = Array.from({ length: n }, (_, i) => i);
  const order: number[] = [];
  while (pool.length) order.push(pool.splice(randomInt(pool.length, source), 1)[0]!);
  return order;
}
