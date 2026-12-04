import { beforeAll, describe, expect, it } from 'vitest';

// Сховище використовує localStorage; у Node його немає — підставляємо простий у пам'яті.
beforeAll(() => {
  const mem = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  };
});

describe('кілька коліс (ФВ-23)', () => {
  it('редагування йде в обране колесо, а поза режимом — в основне', async () => {
    const { useStore, allWheels, selectActiveSectors } = await import('./store');
    const st = useStore.getState();
    st.replaceSectors([{ label: 'A' }, { label: 'B' }]);
    st.setSettings({ mode: 'multiwheel' });
    useStore.getState().addWheel(['x', 'y']);
    expect(useStore.getState().editWheel).toBe(1);
    useStore.getState().addLabels(['z']);
    expect(allWheels(useStore.getState()).map((w) => w.sectors.map((s) => s.label))).toEqual([['A', 'B'], ['x', 'y', 'z']]);
    useStore.getState().setSettings({ mode: 'classic' });
    expect(selectActiveSectors(useStore.getState()).map((s) => s.label)).toEqual(['A', 'B']);
    useStore.getState().addLabels(['C']);
    expect(useStore.getState().sectors.map((s) => s.label)).toEqual(['A', 'B', 'C']);
  });

  it('переможці видаляються з різних коліс і повертаються на свої місця', async () => {
    const { useStore, allWheels } = await import('./store');
    const s = useStore.getState();
    const a = s.sectors[1]!.id; // B на основному
    const x = s.extraWheels[0]!.sectors[0]!.id; // x на другому
    s.removeWinners([a, x]);
    expect(allWheels(useStore.getState()).map((w) => w.sectors.map((q) => q.label))).toEqual([['A', 'C'], ['y', 'z']]);
    useStore.getState().undoRemove();
    expect(allWheels(useStore.getState()).map((w) => w.sectors.map((q) => q.label))).toEqual([['A', 'B', 'C'], ['x', 'y', 'z']]);
  });

  it('не більше 4 коліс; основне не видаляється', async () => {
    const { useStore, MAX_WHEELS } = await import('./store');
    for (let i = 0; i < 5; i++) useStore.getState().addWheel(['a', 'b']);
    expect(useStore.getState().extraWheels.length).toBe(MAX_WHEELS - 1);
    useStore.getState().removeWheel(0);
    expect(useStore.getState().sectors.length).toBeGreaterThan(0);
    useStore.getState().removeWheel(3);
    expect(useStore.getState().extraWheels.length).toBe(MAX_WHEELS - 2);
  });
});
