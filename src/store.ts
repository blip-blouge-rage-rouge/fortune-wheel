import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { randomId, shuffle as shuffleArr } from './lib/rng';
import { addWithLimit, MAX_LABEL, type MultiOrder, type Sector } from './lib/wheel';
import type { ThemeName } from './lib/palettes';
import { detectLang, type Lang } from './i18n';

export type Mode = 'classic' | 'yesno' | 'multi' | 'teams';
export type TeamsHow = 'spin' | 'instant';
export type MusicMode = 'off' | 'spin' | 'always';
export type PointerShape = 'triangle' | 'arrow' | 'pin' | 'needle' | 'gem';
export type SoundKind = 'music' | 'click' | 'fanfare';
export interface Background { kind: 'none' | 'color' | 'image'; color: string }

export interface Settings {
  theme: ThemeName;
  lang: Lang;
  /** Мову обрано вручну — тоді мова Telegram її не перекриває. */
  langChosen: boolean;
  paletteId: string;
  mode: Mode;
  winners: number;
  /** Хто перемагає в серії: перший обраний чи той, хто лишився до останнього (ФВ-20, ред. 1.3). */
  multiOrder: MultiOrder;
  /** Поділ на команди (ФВ-22). */
  teamsCount: number;
  teamsHow: TeamsHow;
  removeAfterWin: boolean;
  durationSec: number;
  sound: boolean;
  /** Фонова музика: вимкнена, лише під час обертання, завжди (ФВ-16). */
  musicMode: MusicMode;
  musicVolume: number;
  sfxVolume: number;
  /** Оформлення (ФВ-26–29, 51). Самі файли (лого, фон, звуки) — в IndexedDB. */
  fontId: string;
  pointer: PointerShape;
  hasLogo: boolean;
  background: Background;
  customSounds: Partial<Record<SoundKind, string>>;
}

export interface HistoryEntry {
  id: string;
  at: number;
  mode: Mode;
  variant?: MultiOrder;
  /** Результати за місцями: [1 місце, 2 місце, …]. */
  results: string[];
  /** Офлайн/локальний генератор — результат без серверної перевірки (ФВ-42). */
  local: true;
}

interface Removed { sector: Sector; index: number }

interface State {
  sectors: Sector[];
  settings: Settings;
  history: HistoryEntry[];
  lastRemoved: Removed[];
  addLabels: (labels: string[]) => number;
  updateSector: (id: string, patch: Partial<Omit<Sector, 'id'>>) => void;
  removeSector: (id: string) => void;
  moveSector: (from: number, to: number) => void;
  shuffle: () => void;
  clear: () => void;
  removeWinners: (ids: string[]) => void;
  undoRemove: () => void;
  setSettings: (patch: Partial<Settings>) => void;
  pushHistory: (e: Omit<HistoryEntry, 'id' | 'at' | 'local'>) => string;
  replaceSectors: (list: { label: string; color?: string }[]) => void;
  clearHistory: () => void;
}

/** Перший запуск на цьому пристрої (ще нічого не збережено) — лише тоді мову можна взяти з Telegram. */
export const isFirstRun = (() => { try { return localStorage.getItem('fortune-wheel-v1') === null; } catch { return false; } })();

const DEMO = ['Аня', 'Богдан', 'Василь', 'Галина', 'Дмитро', 'Олена', 'Тарас', 'Ярина'];
const newId = () => randomId(6);

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      sectors: DEMO.map((label) => ({ id: newId(), label })),
      settings: {
        theme: 'dark',
        lang: detectLang(),
        langChosen: false,
        paletteId: 'neon',
        mode: 'classic',
        winners: 3,
        multiOrder: 'first',
        teamsCount: 2,
        teamsHow: 'spin',
        removeAfterWin: true,
        durationSec: 10,
        sound: true,
        musicMode: 'spin',
        musicVolume: 0.5,
        sfxVolume: 0.8,
        fontId: 'system',
        pointer: 'triangle',
        hasLogo: false,
        background: { kind: 'none', color: '#1a0b2e' },
        customSounds: {},
      },
      history: [],
      lastRemoved: [],

      addLabels: (labels) => {
        const { sectors, rejected } = addWithLimit(get().sectors, labels, newId);
        set({ sectors });
        return rejected;
      },
      updateSector: (id, patch) =>
        set((s) => ({
          sectors: s.sectors.map((x) => (x.id === id ? { ...x, ...patch, label: (patch.label ?? x.label).slice(0, MAX_LABEL) } : x)),
        })),
      removeSector: (id) => set((s) => ({ sectors: s.sectors.filter((x) => x.id !== id) })),
      moveSector: (from, to) =>
        set((s) => {
          const a = s.sectors.slice();
          const [m] = a.splice(from, 1);
          if (m) a.splice(to, 0, m);
          return { sectors: a };
        }),
      shuffle: () => set((s) => ({ sectors: shuffleArr(s.sectors) })),
      clear: () => set({ sectors: [], lastRemoved: [] }),
      removeWinners: (ids) =>
        set((s) => {
          const removed: Removed[] = [];
          s.sectors.forEach((sector, index) => { if (ids.includes(sector.id)) removed.push({ sector, index }); });
          return { sectors: s.sectors.filter((x) => !ids.includes(x.id)), lastRemoved: removed };
        }),
      undoRemove: () =>
        set((s) => {
          const a = s.sectors.slice();
          [...s.lastRemoved].sort((x, y) => x.index - y.index).forEach(({ sector, index }) => a.splice(Math.min(index, a.length), 0, sector));
          return { sectors: a.slice(0, 100), lastRemoved: [] };
        }),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      pushHistory: (e) => {
        const id = newId();
        set((s) => ({ history: [{ ...e, id, at: Date.now(), local: true as const }, ...s.history].slice(0, 200) }));
        return id;
      },
      replaceSectors: (list) => set({ sectors: list.slice(0, 100).map((x) => ({ id: newId(), label: x.label, ...(x.color ? { color: x.color } : {}) })), lastRemoved: [] }),
      clearHistory: () => set({ history: [] }),
    }),
    {
      name: 'fortune-wheel-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Історія — лише за сесію (ФВ-30), тому її не зберігаємо.
      partialize: (s) => ({ sectors: s.sectors, settings: s.settings, lastRemoved: s.lastRemoved }),
      // Нові налаштування в нових версіях отримують значення за замовчуванням.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>;
        return { ...current, ...p, settings: { ...current.settings, ...(p.settings ?? {}) } };
      },
    },
  ),
);
