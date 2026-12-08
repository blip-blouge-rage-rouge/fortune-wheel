import { describe, expect, it } from 'vitest';
import { compressToEncodedURIComponent } from 'lz-string';
import { decodeResult, encodeResult, resultCodeFromHash, resultUrl, type ResultSnapshot } from './resultLink';

const snap: ResultSnapshot = {
  kind: 'story', theme: 'dark', lang: 'uk', fontId: 'caveat', pointer: 'gem', background: '#101020',
  appName: 'Колесо фортуни', kicker: 'Переможець', winners: ['Аня'], footer: '8 груд. · ID: abc · без серверної перевірки',
  wheels: [{ labels: ['Аня', 'Богдан', 'Василь'], colors: ['#ff2bd6', '#22d3ee', '#c084fc'], rotation: 1.25, highlight: 0 }],
};

describe('посилання на картинку результату', () => {
  it('кодує й розкодовує без втрат', () => {
    expect(decodeResult(encodeResult(snap))).toEqual(snap);
    const url = resultUrl('https://x.github.io/fortune-wheel/', snap);
    expect(decodeResult(resultCodeFromHash(new URL(url).hash)!)).toEqual(snap);
  });

  it('100 секторів дають коротке посилання', () => {
    const labels = Array.from({ length: 100 }, (_, i) => `Учасник ${i + 1}`);
    const big: ResultSnapshot = { ...snap, winners: labels, wheels: [{ labels, colors: labels.map((_, i) => ['#ff2bd6', '#22d3ee', '#c084fc'][i % 3]!), rotation: 0, highlight: null }] };
    expect(resultUrl('https://x.github.io/fortune-wheel/', big).length).toBeLessThan(6000);
  });

  it('відкидає пошкоджені й підозрілі дані', () => {
    expect(decodeResult('сміття')).toBeNull();
    const bad = (o: object) => compressToEncodedURIComponent(JSON.stringify({ v: 1, ...snap, ...o }));
    expect(decodeResult(bad({ kind: 'poster' }))).toBeNull();
    expect(decodeResult(bad({ wheels: [{ labels: ['a'], colors: ['url(javascript:x)'], rotation: 0 }] }))).toBeNull();
    expect(decodeResult(bad({ wheels: [] }))).toBeNull();
    expect(decodeResult(bad({ background: 'red; x' }))?.background).toBeUndefined();
    expect(decodeResult(bad({ pointer: 'bomb' }))?.pointer).toBe('triangle');
  });
});
