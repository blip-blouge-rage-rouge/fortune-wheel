import { describe, expect, it } from 'vitest';
import { musicWanted } from './audio';

describe('фонова музика (ФВ-16)', () => {
  it('у режимі «під час обертання» грає лише під час обертання', () => {
    expect(musicWanted('spin', true)).toBe(true);
    expect(musicWanted('spin', false)).toBe(false);
  });
  it('«завжди» грає завжди, «вимк.» — ніколи', () => {
    expect(musicWanted('always', false)).toBe(true);
    expect(musicWanted('off', true)).toBe(false);
  });
});
