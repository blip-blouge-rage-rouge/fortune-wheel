import { describe, expect, it } from 'vitest';
import { planSpin, rotationAt, sectorAtRotation } from './spin';
import { randomFloat, randomInt } from './rng';

describe('план обертання', () => {
  it('завжди зупиняється на заздалегідь обраному секторі', () => {
    for (let k = 0; k < 3000; k++) {
      const n = 1 + randomInt(100);
      const target = randomInt(n);
      const style = k % 2 ? 'intrigue' : 'fast';
      const plan = planSpin({
        startRotation: randomFloat() * 1000,
        sectorCount: n,
        targetIndex: target,
        durationMs: 2000 + randomInt(18000),
        style,
        rand: randomFloat,
      });
      expect(sectorAtRotation(plan.endRotation, n)).toBe(target);
      expect(sectorAtRotation(rotationAt(plan, plan.durationMs), n)).toBe(target);
      if (style === 'intrigue') {
        // «Майже зупинка» — у сусідньому секторі, з якого колесо доверне на ціль.
        expect(sectorAtRotation(plan.nearStopRotation, n)).toBe((target + 1) % n);
      }
    }
  });

  it('поворот неперервний і не йде назад', () => {
    for (const style of ['intrigue', 'fast'] as const) {
      const plan = planSpin({ startRotation: 1, sectorCount: 37, targetIndex: 5, durationMs: 10_000, style, rand: () => 0.5 });
      expect(rotationAt(plan, 0)).toBeCloseTo(1, 9);
      let prev = -Infinity;
      for (let t = 0; t <= 10_000; t += 16) {
        const r = rotationAt(plan, t);
        expect(r).toBeGreaterThanOrEqual(prev - 1e-9);
        if (prev !== -Infinity) expect(r - prev).toBeLessThan(1); // без стрибків
        prev = r;
      }
    }
  });

  it('у фазі «майже зупинки» швидкість близька до нуля', () => {
    const plan = planSpin({ startRotation: 0, sectorCount: 10, targetIndex: 3, durationMs: 10_000, style: 'intrigue', rand: () => 0.5 });
    const tStop = plan.durationMs * plan.phase1Ratio;
    const v = (rotationAt(plan, tStop + 50) - rotationAt(plan, tStop - 50)) / 0.1; // рад/с
    expect(v).toBeLessThan(0.1);
  });

  it('детермінований: однакові параметри — однакова анімація', () => {
    const args = { startRotation: 3, sectorCount: 12, targetIndex: 7, durationMs: 8000, style: 'intrigue' as const, rand: () => 0.42 };
    const a = planSpin(args);
    const b = planSpin(args);
    expect(rotationAt(a, 4321)).toBe(rotationAt(b, 4321));
  });
});
