import { describe, expect, it } from 'vitest';
import { addWithLimit, clampWinners, labelLevel, MAX_SECTORS, parseList, seriesStyles } from './wheel';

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
});
