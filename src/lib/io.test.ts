import { describe, expect, it } from 'vitest';
import {
  columnValues, decodeShare, encodeShare, guessColumn, guessHeader, makeWheelFile, normalizeTable,
  parseWheelFile, shareCodeFromHash, shareUrl, tableFromCsv,
} from './io';

describe('П-02: імпорт CSV', () => {
  it('визначає роздільник і пропускає порожні рядки', () => {
    expect(tableFromCsv('Ім’я;Місто\nАня;Київ\n\nБорис;Львів\n')).toEqual([['Ім’я', 'Місто'], ['Аня', 'Київ'], ['Борис', 'Львів']]);
    expect(tableFromCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('прибирає BOM і лапки', () => {
    expect(tableFromCsv('﻿"Аня, мала"\nБорис')).toEqual([['Аня, мала'], ['Борис']]);
  });
  it('у таблиці «№;Нік;Коментар» обирає стовпець з ніками і бачить заголовок', () => {
    const tb = tableFromCsv('№;Нік;Коментар\n1;@anya;класне колесо\n2;@bohdan;хочу виграти\n3;@vasyl;+');
    expect(guessColumn(tb)).toBe(1);
    expect(guessHeader(tb, 1)).toBe(true);
    expect(columnValues(tb, 1, true)).toEqual(['@anya', '@bohdan', '@vasyl']);
  });
  it('список без заголовка не втрачає перший рядок', () => {
    const tb = tableFromCsv('Аня\nБорис\nВіка');
    expect(guessHeader(tb, 0)).toBe(false);
  });
  it('100 рядків → 100 значень', () => {
    const csv = Array.from({ length: 100 }, (_, i) => `@user_${i + 1}`).join('\n');
    const t = tableFromCsv(csv);
    expect(columnValues(t, 0, false)).toHaveLength(100);
  });
  it('обирає найповніший стовпець і впізнає заголовок', () => {
    const t = normalizeTable([['№', 'Нік', ''], [1, '@a', null], [2, '@b', 'x'], [null, '@c', null]]);
    expect(guessColumn(t)).toBe(1);
    expect(guessHeader(t, 1)).toBe(true);
    expect(columnValues(t, 1, true)).toEqual(['@a', '@b', '@c']);
  });
  it('нормалізує дати й числа з Excel', () => {
    expect(normalizeTable([[new Date('2026-12-06T00:00:00Z'), 42, true]])).toEqual([['2026-12-06', '42', 'true']]);
  });
});

describe('П-08: файл колеса', () => {
  const file = makeWheelFile([{ label: 'Аня' }, { label: 'Борис', color: '#ff0000' }], { paletteId: 'neon', durationSec: 10, mode: 'multi', winners: 2 }, new Date('2026-12-03T00:00:00Z'));

  it('експорт → імпорт дає те саме', () => {
    const r = parseWheelFile(JSON.stringify(file));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.sectors).toEqual(file.sectors);
      expect(r.value.settings).toEqual(file.settings);
    }
  });
  it('відхиляє чужі й пошкоджені файли', () => {
    expect(parseWheelFile('{oops')).toEqual({ ok: false, error: 'json' });
    expect(parseWheelFile('{"format":"other"}')).toEqual({ ok: false, error: 'format' });
    expect(parseWheelFile(JSON.stringify({ ...file, version: 99 }))).toEqual({ ok: false, error: 'version' });
    expect(parseWheelFile(JSON.stringify({ ...file, sectors: [] }))).toEqual({ ok: false, error: 'empty' });
  });
  it('переносить оформлення (шрифт, стрілку, колір фону) і відкидає невідоме', () => {
    const f = makeWheelFile([{ label: 'a' }], { fontId: 'unbounded', pointer: 'gem', backgroundColor: '#112233', multiOrder: 'last' });
    const r = parseWheelFile(JSON.stringify(f));
    expect(r.ok && r.value.settings).toEqual({ fontId: 'unbounded', pointer: 'gem', backgroundColor: '#112233', multiOrder: 'last' });
    const bad = parseWheelFile(JSON.stringify({ ...f, settings: { pointer: '<script>', backgroundColor: 'url(x)', fontId: '../../x' } }));
    expect(bad.ok && bad.value.settings).toEqual({});
  });
  it('очищає небезпечні значення', () => {
    const r = parseWheelFile(JSON.stringify({ ...file, sectors: [{ label: 'x', color: 'red;background:url(x)' }, { label: 'y'.repeat(99) }], settings: { durationSec: 999 } }));
    expect(r.ok && r.value.sectors[0]).toEqual({ label: 'x' });
    expect(r.ok && r.value.sectors[1]!.label.length).toBe(60);
    expect(r.ok && r.value.settings.durationSec).toBe(20);
  });
});

describe('П-09: посилання на колесо', () => {
  it('кодує й декодує сектори, кольори і палітру', () => {
    const p = { sectors: [{ label: 'Аня' }, { label: 'Борис', color: '#00ff00' }], paletteId: 'candy' };
    expect(decodeShare(encodeShare(p))).toEqual(p);
  });
  it('100 секторів вміщуються в розумне посилання', () => {
    const p = { sectors: Array.from({ length: 100 }, (_, i) => ({ label: `@user_${i + 1}` })) };
    const url = shareUrl('https://blip-blouge-rage-rouge.github.io/fortune-wheel/', p);
    expect(url.length).toBeLessThan(2000);
    expect(decodeShare(shareCodeFromHash(new URL(url).hash)!)).toEqual(p);
  });
  it('повертає null на сміття', () => {
    expect(decodeShare('garbage')).toBeNull();
    expect(shareCodeFromHash('#other=1')).toBeNull();
  });
});
