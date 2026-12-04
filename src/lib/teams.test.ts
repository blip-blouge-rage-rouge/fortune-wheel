import { describe, expect, it } from 'vitest';
import { assignInstant, clampTeams, pickOrder, teamOfPick, teamSizes } from './teams';

describe('поділ на команди (ФВ-22)', () => {
  it('команди рівні з точністю до одного учасника', () => {
    expect(teamSizes(10, 3)).toEqual([4, 3, 3]);
    expect(teamSizes(8, 4)).toEqual([2, 2, 2, 2]);
    for (let n = 2; n <= 100; n++) for (let k = 2; k <= Math.min(10, n); k++) {
      const s = teamSizes(n, k);
      expect(s.reduce((a, b) => a + b, 0)).toBe(n);
      expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
    }
  });
  it('миттєвий розподіл: кожен учасник рівно в одній команді, розміри як у teamSizes', () => {
    const people = Array.from({ length: 23 }, (_, i) => `p${i}`);
    const teams = assignInstant(people, 4);
    expect(teams.map((t) => t.length)).toEqual(teamSizes(23, 4));
    expect(teams.flat().sort()).toEqual([...people].sort());
  });
  it('обертаннями: кожен обраний рівно раз, роздача по колу дає ті самі розміри', () => {
    const order = pickOrder(17);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 17 }, (_, i) => i));
    const sizes = new Array(5).fill(0);
    order.forEach((_, i) => sizes[teamOfPick(i, 5)]++);
    expect(sizes).toEqual(teamSizes(17, 5));
  });
  it('кількість команд обмежена 2…10 і кількістю учасників', () => {
    expect(clampTeams(5, 3)).toBe(3);
    expect(clampTeams(1, 10)).toBe(2);
    expect(clampTeams(20, 50)).toBe(10);
  });
  it('розподіл рівноймовірний: кожен потрапляє в кожну з 2 команд ~50%', () => {
    const hits = new Array(6).fill(0);
    for (let r = 0; r < 4000; r++) assignInstant([0, 1, 2, 3, 4, 5], 2)[0]!.forEach((x) => hits[x]++);
    for (const h of hits) expect(Math.abs(h / 4000 - 0.5)).toBeLessThan(0.04);
  });
});
