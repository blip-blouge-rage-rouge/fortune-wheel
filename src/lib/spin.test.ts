import { describe, expect, it } from 'vitest';
import { ENDING_WEIGHTS, planSpin, rotationAt, sectorAtRotation, stopRotationAt, STOP_MS, velocityAt, type Ending } from './spin';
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
      if (plan.ending === 'creep') {
        // «Майже зупинка» — у сусідньому секторі, з якого колесо доверне на ціль.
        expect(sectorAtRotation(plan.nearStopRotation, n)).toBe((target + 1) % n);
      } else {
        expect(plan.nearStopRotation).toBe(plan.endRotation);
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
    const plan = planSpin({ startRotation: 0, sectorCount: 10, targetIndex: 3, durationMs: 10_000, style: 'intrigue', rand: () => 0.5, ending: 'creep' });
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

  it('фінали з інтригою трапляються всі три й приблизно у заданих пропорціях', () => {
    const counts: Record<Ending, number> = { clean: 0, edge: 0, creep: 0 };
    for (let k = 0; k < 6000; k++) {
      counts[planSpin({ startRotation: 0, sectorCount: 2, targetIndex: randomInt(2), durationMs: 10_000, style: 'intrigue', rand: randomFloat }).ending]++;
    }
    for (const e of Object.keys(counts) as Ending[]) expect(Math.abs(counts[e] / 6000 - ENDING_WEIGHTS[e])).toBeLessThan(0.03);
  });

  it('у режимі Так / Ні фінал не видає результат: «майже зупинка» буває і не буває', () => {
    // Для обох результатів зустрічаються і зупинка біля краю, і доворот — шаблону немає.
    const seen = new Set<string>();
    for (let k = 0; k < 2000; k++) {
      const t = randomInt(2);
      const p = planSpin({ startRotation: randomFloat() * 10, sectorCount: 2, targetIndex: t, durationMs: 10_000, style: 'intrigue', rand: randomFloat });
      seen.add(`${t}:${p.ending}`);
    }
    expect(seen.size).toBe(6);
  });

  it('край «edge» — у межах 3–7° від межі на широких секторах', () => {
    for (let k = 0; k < 500; k++) {
      const p = planSpin({ startRotation: 0, sectorCount: 2, targetIndex: 0, durationMs: 10_000, style: 'intrigue', rand: randomFloat, ending: 'edge' });
      const phi = ((-p.endRotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const deg = (phi * 180) / Math.PI; // від межі виходу сектору 0 (0°)
      expect(deg).toBeGreaterThan(2.8);
      expect(deg).toBeLessThan(6.5);
    }
  });

  it('інтрига не згасає рано: на 70% часу колесо ще відчутно крутиться', () => {
    const plan = planSpin({ startRotation: 0, sectorCount: 2, targetIndex: 0, durationMs: 10_000, style: 'intrigue', rand: () => 0.5, ending: 'clean' });
    const v0 = velocityAt(plan, 100);
    const v70 = velocityAt(plan, 7000);
    expect(v70 / v0).toBeGreaterThan(0.05); // ≥5% початкової швидкості
    // Залишок шляху після 70% часу — понад пів оберту: результат ще невідомий.
    expect(plan.endRotation - rotationAt(plan, 7000)).toBeGreaterThan(Math.PI);
  });
});

describe('екстрена зупинка', () => {
  it('гальмує від поточної швидкості до нуля без ривка і за STOP_MS', () => {
    const v = 0.02; // рад/мс
    const r0 = 5;
    const early = (stopRotationAt(r0, v, 10) - r0) / 10;
    expect(Math.abs(early - v) / v).toBeLessThan(0.05); // швидкість на старті ≈ поточній
    const end = stopRotationAt(r0, v, STOP_MS);
    expect(stopRotationAt(r0, v, STOP_MS + 500)).toBe(end); // далі не рухається
    expect(end).toBeCloseTo(r0 + (v * STOP_MS) / 2, 9);
  });
});
