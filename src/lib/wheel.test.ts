import { describe, expect, it } from 'vitest';
import { addWithLimit, clampWinners, labelLevel, MAX_SECTORS, parseList, planSeries, rankElimination, seriesStyles, turboTiming, TURBO_TOTAL_MS } from './wheel';

describe('введення секторів', () => {
  it('ФВ-02: кожен непорожній рядок — сектор', () => {
    expect(parseList('  Аня \n\nБорис\r\n  \nВіка')).toEqual(['Аня', 'Борис', 'Віка']);
  });
  it('ФВ-02: прибирає дублікати без урахування регістру', () => {
    expect(parseList('Аня\nаня\nБорис', { dedupe: true })).toEqual(['Аня', 'Борис']);
  });
  it('обрізає задовгі підписи до 60 символів', () => {
    expect(parseList('x'.repeat(80))[0]).toHaveLength(60);
  });
  it('ФВ-08: не дає перевищити 100 секторів', () => {
    let id = 0;
    const first = addWithLimit([], Array.from({ length: 95 }, (_, i) => `#${i}`), () => String(id++));
    const second = addWithLimit(first.sectors, Array.from({ length: 10 }, (_, i) => `+${i}`), () => String(id++));
    expect(second.sectors).toHaveLength(MAX_SECTORS);
    expect(second.rejected).toBe(5);
  });
});

describe('відображення і серії', () => {
  it('ФВ-49: рівні підписів', () => {
    expect(labelLevel(20)).toBe('full');
    expect(labelLevel(30)).toBe('full');
    expect(labelLevel(50)).toBe('short');
    expect(labelLevel(98)).toBe('none');
  });
  it('ФВ-50: проміжні швидкі, фінал з інтригою', () => {
    expect(seriesStyles(1)).toEqual(['intrigue']);
    expect(seriesStyles(3)).toEqual(['fast', 'fast', 'intrigue']);
  });
  it('кількість переможців не перевищує кількість секторів', () => {
    expect(clampWinners(10, 4)).toBe(4);
    expect(clampWinners(0, 4)).toBe(1);
  });

  it('ФВ-50: у турнірі інтрига — у двох останніх обертаннях', () => {
    expect(seriesStyles(4, 2)).toEqual(['fast', 'fast', 'intrigue', 'intrigue']);
  });
});

describe('серія «Кілька переможців» (ФВ-20, ред. 1.3)', () => {
  it('«перший обраний»: якщо розподіляються всі сектори, колесо з одним сектором не крутиться', () => {
    expect(planSeries('first', 100, 100)).toMatchObject({ places: 100, animated: 99, autoLast: true });
    expect(planSeries('first', 100, 5)).toMatchObject({ places: 5, animated: 5, autoLast: false });
    expect(planSeries('first', 3, 10)).toMatchObject({ places: 3, animated: 2, autoLast: true });
  });
  it('«перший обраний»: фінальна інтрига — на останньому обертанні з анімацією', () => {
    const p = planSeries('first', 100, 100);
    expect(p.styles).toHaveLength(99);
    expect(p.styles[98]).toBe('intrigue');
    expect(p.styles.filter((s) => s === 'intrigue')).toHaveLength(1);
  });
  it('«до останнього»: n−1 вибувань, інтрига у двох останніх', () => {
    const p = planSeries('last', 10, 3);
    expect(p).toMatchObject({ places: 10, animated: 9, autoLast: true });
    expect(p.styles.slice(-2)).toEqual(['intrigue', 'intrigue']);
    expect(p.styles.filter((s) => s === 'intrigue')).toHaveLength(2);
    expect(planSeries('last', 2, 1)).toMatchObject({ animated: 1, styles: ['intrigue'] });
  });
  it('«до останнього»: місця — у зворотному порядку вибування', () => {
    // вибули A, B, C; лишився D → 1 D, 2 C, 3 B, 4 A
    expect(rankElimination(['A', 'B', 'C'], 'D')).toEqual(['D', 'C', 'B', 'A']);
  });
});

describe('«Прискорити»', () => {
  it('97 проміжних обертань укладаються в кілька секунд', () => {
    const { spinMs, pauseMs } = turboTiming(97);
    expect(spinMs).toBeGreaterThanOrEqual(60);
    expect(97 * (spinMs + pauseMs)).toBeLessThanOrEqual(8_000);
  });
  it('кілька проміжних — у межах TURBO_TOTAL_MS і не довші за 1,5 с кожне', () => {
    const { spinMs, pauseMs } = turboTiming(3);
    expect(spinMs).toBeLessThanOrEqual(1500);
    expect(3 * (spinMs + pauseMs)).toBeLessThanOrEqual(TURBO_TOTAL_MS + 1);
  });
});
