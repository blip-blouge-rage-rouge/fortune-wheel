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

/**
 * Як закінчується обертання з інтригою. Обирається випадково й НЕ впливає на результат —
 * лише на те, як він «подається», щоб фінал не можна було вгадати за шаблоном:
 *  - clean — плавна зупинка будь-де всередині сектору;
 *  - edge  — зупинка на самому краю, за мить до переходу в наступний сектор;
 *  - creep — майже зупинка в сусідньому секторі й повільний доворот через межу.
 */
export type Ending = 'clean' | 'edge' | 'creep';

export interface SpinPlan {
  style: SpinStyle;
  ending: Ending;
  sectorCount: number;
  targetIndex: number;
  durationMs: number;
  startRotation: number;
  endRotation: number;
  /** Поворот у момент «майже зупинки» (для ending = creep; інакше дорівнює endRotation). */
  nearStopRotation: number;
  /** Частка тривалості, відведена на першу фазу. */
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
  /** Джерело випадковості для «подачі» (не впливає на результат). Повертає [0,1). */
  rand: () => number;
  /** Примусовий варіант фіналу (для тестів). */
  ending?: Ending;
}

/** Імовірності фіналів з інтригою. */
export const ENDING_WEIGHTS: Record<Ending, number> = { clean: 0.4, edge: 0.3, creep: 0.3 };

function pickEnding(r: number): Ending {
  if (r < ENDING_WEIGHTS.clean) return 'clean';
  if (r < ENDING_WEIGHTS.clean + ENDING_WEIGHTS.edge) return 'edge';
  return 'creep';
}

export function planSpin(p: PlanInput): SpinPlan {
  const { startRotation, sectorCount: n, targetIndex, durationMs, style, rand } = p;
  if (n < 1) throw new RangeError('planSpin: немає секторів');
  if (targetIndex < 0 || targetIndex >= n) throw new RangeError('planSpin: targetIndex поза межами');
  const a = TAU / n;
  const seconds = durationMs / 1000;
  const ending: Ending = style === 'fast' ? 'clean' : (p.ending ?? pickEnding(rand()));

  // Вказівник входить у сектор з боку (index+1)·a і виходить з боку index·a.
  // u — де всередині сектору зупинитися (0 — край виходу, 1 — край входу).
  // Відстань до краю задано в радіанах (≈3–6°), щоб на широких секторах (Так / Ні) «край»
  // був справді краєм, але результат лишався однозначно видимим; на вузьких — не більше чверті сектору.
  let u: number;
  if (ending === 'edge') u = Math.min(0.25, (0.05 + rand() * 0.06) / a);
  else if (ending === 'creep') u = 1 - Math.min(0.3, (0.05 + rand() * 0.12) / a);
  else u = 0.15 + rand() * 0.7;
  const phiFinal = (targetIndex + u) * a;

  const turns = style === 'intrigue'
    ? Math.max(4, Math.min(20, Math.round(seconds * 0.9)))
    : Math.max(2, Math.round(seconds * 0.8));

  const base = mod(-phiFinal - startRotation, TAU);
  const endRotation = startRotation + turns * TAU + base;

  let nearStopRotation = endRotation;
  let phase1Ratio = 1;
  if (ending === 'creep') {
    // Майже зупинка в сусідньому секторі (targetIndex+1), трохи до межі, потім доворот.
    const margin = Math.min(0.25 * a, 0.03 + rand() * 0.06);
    nearStopRotation = endRotation - ((1 - u) * a + margin);
    phase1Ratio = 0.86;
  }

  return { style, ending, sectorCount: n, targetIndex, durationMs, startRotation, endRotation, nearStopRotation, phase1Ratio };
}

/**
 * Сповільнення для інтриги: швидкість спадає майже лінійно (а не обвалюється на старті),
 * тож колесо крутиться відчутно аж до останніх секунд і результат лишається невідомим.
 */
const easeIntrigue = (t: number) => 1 - Math.pow(1 - t, 2.2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Поворот колеса через elapsedMs від старту. */
export function rotationAt(plan: SpinPlan, elapsedMs: number): number {
  const t = clamp01(elapsedMs / plan.durationMs);
  if (plan.style === 'fast') {
    return plan.startRotation + (plan.endRotation - plan.startRotation) * easeOutCubic(t);
  }
  const r = plan.phase1Ratio;
  if (t <= r) {
    return plan.startRotation + (plan.nearStopRotation - plan.startRotation) * easeIntrigue(t / r);
  }
  const t2 = (t - r) / (1 - r);
  return plan.nearStopRotation + (plan.endRotation - plan.nearStopRotation) * easeInOutSine(t2);
}

/** Миттєва кутова швидкість (рад/мс) — потрібна для плавної екстреної зупинки. */
export function velocityAt(plan: SpinPlan, elapsedMs: number): number {
  const h = 4;
  return (rotationAt(plan, elapsedMs + h) - rotationAt(plan, elapsedMs - h)) / (2 * h);
}

/** Тривалість екстреної зупинки, мс. */
export const STOP_MS = 700;

/** Поворот під час екстреної зупинки: рівномірне гальмування від поточної швидкості до нуля. */
export function stopRotationAt(fromRotation: number, velocity: number, elapsedMs: number): number {
  const t = clamp01(elapsedMs / STOP_MS);
  return fromRotation + (velocity * STOP_MS / 2) * (1 - (1 - t) * (1 - t));
}
