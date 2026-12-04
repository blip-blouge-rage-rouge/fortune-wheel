import { describe, expect, it } from 'vitest';
import { detectTemplate, numbers, TEMPLATES } from './templates';
import { MAX_LABEL, MAX_SECTORS } from './wheel';

describe('шаблони (ФВ-05)', () => {
  it('числа 1…N у межах 2…100', () => {
    expect(numbers(5)).toEqual(['1', '2', '3', '4', '5']);
    expect(numbers(1)).toHaveLength(2);
    expect(numbers(500)).toHaveLength(MAX_SECTORS);
  });
  it('кожен шаблон дає 2…100 непорожніх підписів до 60 символів обома мовами', () => {
    for (const t of TEMPLATES) {
      for (const lang of ['uk', 'en'] as const) {
        const items = t.items(lang, 10);
        expect(items.length).toBeGreaterThanOrEqual(2);
        expect(items.length).toBeLessThanOrEqual(MAX_SECTORS);
        for (const s of items) {
          expect(s.trim()).not.toBe('');
          expect(s.length).toBeLessThanOrEqual(MAX_LABEL);
        }
      }
    }
  });
  it('українська абетка: 32 літери з Ґ, Є, І, Ї', () => {
    const uk = TEMPLATES.find((t) => t.id === 'letters')!.items('uk', 0);
    expect(uk).toHaveLength(32);
    for (const ch of ['Ґ', 'Є', 'І', 'Ї']) expect(uk).toContain(ch);
  });

  it('визначає шаблон на колесі за вмістом і «забуває», якщо сектори змінили', () => {
    expect(detectTemplate(numbers(20))).toMatchObject({ template: { id: 'numbers' }, n: 20 });
    expect(detectTemplate(numbers(6))?.template.id).toBe('dice');
    const food = TEMPLATES.find((x) => x.id === 'food')!.items('en', 0);
    expect(detectTemplate(food)?.template.id).toBe('food');
    expect(detectTemplate([...food, 'Борщ ще раз'])).toBeNull();
    expect(detectTemplate(['Аня', 'Богдан'])).toBeNull();
  });
});
