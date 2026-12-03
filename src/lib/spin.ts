/**
 * Геометрія колеса та план анімації обертання (ФВ-13, ФВ-14, ФВ-50).
 *
 * Домовленості:
 *  - сектор i займає кути [i·a, (i+1)·a] за годинниковою стрілкою від верху, a = 2π/n;
 *  - rotation — поворот колеса за годинниковою стрілкою (радіани, лише зростає);
 *  - вказівник нерухомий угорі, під ним опиняється локальний кут φ = (−rotation) mod 2π.
 *
 * Результат обирається ДО анімації (targetIndex), план лише відтворює його.
 * План детермінований: однакові параметри дають однакову анімацію на всіх пристроях (база для Е2).
 */

const TAU = Math.PI * 2;

export type SpinStyle = 'intrigue' | 'fast';

export interface SpinPlan {
  style: SpinStyle;
  sectorCount: number;
  targetIndex: number;
  durationMs: number;
  startRotation: number;
  endRotation: number;
  /** Поворот у момент «майже зупинки» (лише для intrigue). */
  nearStopRotation: number;
  /** Частка тривалості, відведена на першу фазу (розгін і довге сповільнення). */
  phase1Ratio: number;
}

export const mod = (x: number, m: number) => ((x % m) + m) % m;

/** Індекс сектору під вказівником для заданого повороту. */
export function sectorAtRotation(rotation: number, sectorCount: number): number {
  const a = TAU / sectorCount;
  const phi = mod(-rotation, TAU);
  return Math.min(sectorCount - 1, Math.floor(phi / a));
}

export interface PlanInput {
  startRotation: number;
  sectorCount: number;
  targetIndex: number;
  durationMs: number;
  style: SpinStyle;
  /** Джерело випадковості для «природності» (не впливає на результат). Повертає [0,1). */
  rand: () => number;
}

export function planSpin(p: PlanInput): SpinPlan {
  const { startRotation, sectorCount: n, targetIndex, durationMs, style, rand } = p;
  if (n < 1) throw new RangeError('planSpin: немає секторів');
  if (targetIndex < 0 || targetIndex >= n) throw new RangeError('planSpin: targetIndex поза межами');
  const a = TAU / n;
  const seconds = durationMs / 1000;

  // Де всередині цільового сектору зупиниться вказівник (u — частка сектору).
  // Для «інтриги» зупинка ближче до межі, з якої колесо «перелазить», щоб доворот був помітним.
  const u = style === 'intrigue' ? 0.5 + rand() * 0.3 : 0.2 + rand() * 0.6;
  const phiFinal = (targetIndex + u) * a;

  const turns = style === 'intrigue'
    ? Math.max(3, Math.min(16, Math.round(seconds * 0.7)))
    : Math.max(2, Math.round(seconds * 0.8));

  const base = mod(-phiFinal - startRotation, TAU);
  const endRotation = startRotation + turns * TAU + base;

  let nearStopRotation = endRotation;
  let phase1Ratio = 1;
  if (style === 'intrigue') {
    // Майже зупинка: вказівник ще в сусідньому секторі (targetIndex+1), трохи до межі.
    const margin = (0.06 + rand() * 0.08) * Math.min(a, 0.35);
    const creep = (1 - u) * a + margin; // кут, який колесо «довертає» після майже зупинки
    nearStopRotation = endRotation - creep;
    phase1Ratio = 0.8;
  }

  return { style, sectorCount: n, targetIndex, durationMs, startRotation, endRotation, nearStopRotation, phase1Ratio };
}

const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Поворот колеса через elapsedMs від старту. */
export function rotationAt(plan: SpinPlan, elapsedMs: number): number {
  const t = clamp01(elapsedMs / plan.durationMs);
  if (plan.style === 'fast') {
    return plan.startRotation + (plan.endRotation - plan.startRotation) * easeOutCubic(t);
  }
  const r = plan.phase1Ratio;
  if (t <= r) {
    return plan.startRotation + (plan.nearStopRotation - plan.startRotation) * easeOutQuint(t / r);
  }
  const t2 = (t - r) / (1 - r);
  return plan.nearStopRotation + (plan.endRotation - plan.nearStopRotation) * easeInOutCubic(t2);
}
