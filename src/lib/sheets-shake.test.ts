import { describe, expect, it } from 'vitest';
import { looksLikeHtml, sheetCsvUrl } from './sheets';
import { SHAKE_THRESHOLD, ShakeDetector } from './shake';

const ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';

describe('Google Sheets (ФВ-04)', () => {
  it('звичайне посилання → gviz CSV з потрібним аркушем', () => {
    expect(sheetCsvUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=123`))
      .toEqual({ kind: 'gviz', url: `https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?tqx=out%3Acsv&gid=123` });
    expect(sheetCsvUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`)?.url)
      .toBe(`https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?tqx=out%3Acsv`);
  });
  it('опубліковане в інтернеті → pub?output=csv', () => {
    expect(sheetCsvUrl('https://docs.google.com/spreadsheets/d/e/2PACX-1vQODu_Au-Ynem/pubhtml?gid=7&single=true'))
      .toEqual({ kind: 'pub', url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQODu_Au-Ynem/pub?output=csv&gid=7&single=true' });
  });
  it('відкидає не-таблиці', () => {
    expect(sheetCsvUrl('https://example.com/spreadsheets/d/x')).toBeNull();
    expect(sheetCsvUrl('https://docs.google.com/document/d/abc/edit')).toBeNull();
    expect(sheetCsvUrl('не посилання')).toBeNull();
  });
  it('розпізнає сторінку входу замість CSV', () => {
    expect(looksLikeHtml('<!DOCTYPE html><html>')).toBe(true);
    expect(looksLikeHtml('"Ім’я"\n"Аня"')).toBe(false);
  });
});

describe('струшування (ФВ-12)', () => {
  const run = (d: ShakeDetector, samples: [number, number, number][], step = 50, t0 = 0) =>
    samples.map((s, i) => d.feed(s[0], s[1], s[2], t0 + i * step)).filter(Boolean).length;
  const still: [number, number, number][] = Array.from({ length: 40 }, () => [0.1, 9.8, 0.2]);
  const shake: [number, number, number][] = Array.from({ length: 10 }, (_, i) => (i % 2 ? [15, 9.8, 3] : [-15, 9.8, -3]));

  it('телефон у руці чи на столі не запускає колесо', () => {
    const d = new ShakeDetector(SHAKE_THRESHOLD.high);
    const walk: [number, number, number][] = Array.from({ length: 60 }, (_, i) => [Math.sin(i / 3) * 2, 9.8 + Math.cos(i / 4) * 2, 0.5]);
    expect(run(d, [...still, ...walk])).toBe(0);
  });
  it('струшування спрацьовує один раз, а не на кожен ривок', () => {
    const d = new ShakeDetector(SHAKE_THRESHOLD.medium);
    expect(run(d, [...still, ...shake])).toBe(1);
  });
  it('після паузи можна струснути знову', () => {
    const d = new ShakeDetector(SHAKE_THRESHOLD.medium);
    expect(run(d, shake, 50, 0)).toBe(1);
    expect(run(d, shake, 50, 3000)).toBe(1);
  });
  it('низька чутливість ігнорує легке струшування, висока — ловить', () => {
    const light: [number, number, number][] = Array.from({ length: 10 }, (_, i) => (i % 2 ? [6, 9.8, 0] : [-6, 9.8, 0]));
    expect(run(new ShakeDetector(SHAKE_THRESHOLD.low), light)).toBe(0);
    expect(run(new ShakeDetector(SHAKE_THRESHOLD.high), light)).toBe(1);
  });
});
