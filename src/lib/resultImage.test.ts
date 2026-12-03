import { describe, expect, it } from 'vitest';
import { placesLayout } from './resultImage';

describe('картинка з таблицею місць (ФВ-34)', () => {
  it('100 місць уміщаються: 4 стовпці, без колеса, рядки не дрібніші за 36 px', () => {
    for (const availH of [1136, 1490]) { // допис, сторіс
      const L = placesLayout(99, availH, 210, 800);
      expect(L.cols).toBe(4);
      expect(L.wheelSize).toBe(0);
      expect(L.rows * L.lineH).toBeLessThanOrEqual(availH - 210);
      expect(L.lineH).toBeGreaterThanOrEqual(36);
    }
  });
  it('для кількох місць колесо лишається', () => {
    expect(placesLayout(2, 1136, 210, 680).wheelSize).toBeGreaterThan(340);
  });
});
