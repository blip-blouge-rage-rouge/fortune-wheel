import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { randomId, shuffle as shuffleArr } from './lib/rng';
import { addWithLimit, MAX_LABEL, type MultiOrder, type Sector } from './lib/wheel';
import type { ThemeName } from './lib/palettes';
import { detectLang, type Lang } from './i18n';

export type Mode = 'classic' | 'yesno' | 'multi' | 'teams' | 'multiwheel';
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
  /** Показувати довідку при запуску. */
  showGuide: boolean;
  /** Запуск струшуванням (ФВ-12). */
  shakeEnabled: boolean;
  shakeSensitivity: 'low' | 'medium' | 'high';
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

interface Removed { sector: Sector; index: number; /** Номер колеса (0 — основне) у режимі «Кілька коліс». */ wheel?: number }

/** Додаткове колесо для режиму «Кілька коліс» (ФВ-23). Основне колесо — це `sectors`. */
export interface ExtraWheel { id: string; name: string; sectors: Sector[] }
export const MAX_WHEELS = 4;

interface State {
  sectors: Sector[];
  settings: Settings;
  history: HistoryEntry[];
  lastRemoved: Removed[];
  /** Режим «Кілька коліс» (ФВ-23): додаткові колеса, назва основного й колесо, яке зараз редагується. */
  extraWheels: ExtraWheel[];
  mainName: string;
  editWheel: number;
  addWheel: (labels: string[]) => void;
  removeWheel: (index: number) => void;
  renameWheel: (index: number, name: string) => void;
  setEditWheel: (index: number) => void;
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

/** Індекс колеса, яке редагується: у режимі «Кілька коліс» — обране, інакше — основне. */
export const activeWheelIndex = (s: Pick<State, 'settings' | 'editWheel' | 'extraWheels'>) =>
  s.settings.mode === 'multiwheel' ? Math.max(0, Math.min(s.editWheel, s.extraWheels.length)) : 0;
const EMPTY: Sector[] = [];
const listAt = (s: Pick<State, 'sectors' | 'extraWheels'>, i: number): Sector[] => (i === 0 ? s.sectors : s.extraWheels[i - 1]?.sectors ?? EMPTY);
const withList = (s: Pick<State, 'extraWheels'>, i: number, list: Sector[]): Partial<State> =>
  i === 0 ? { sectors: list } : { extraWheels: s.extraWheels.map((w, k) => (k === i - 1 ? { ...w, sectors: list } : w)) };
/** Сектори колеса, яке зараз редагується (для редактора, імпорту, шаблонів, «Поділитися»). */
export const selectActiveSectors = (s: State) => listAt(s, activeWheelIndex(s));
/** Усі колеса для режиму «Кілька коліс»: основне + додаткові. */
export const allWheels = (s: Pick<State, 'sectors' | 'extraWheels' | 'mainName'>) => [{ id: 'main', name: s.mainName, sectors: s.sectors }, ...s.extraWheels];
/** Змінює список активного колеса. */
const onActive = (s: State, f: (list: Sector[]) => Sector[]) => { const i = activeWheelIndex(s); return withList(s, i, f(listAt(s, i))); };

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
        showGuide: true,
        shakeEnabled: false,
        shakeSensitivity: 'medium',
      },
      history: [],
      lastRemoved: [],
      extraWheels: [],
      mainName: '',
      editWheel: 0,

      addWheel: (labels) => set((s) => {
        if (s.extraWheels.length >= MAX_WHEELS - 1) return {};
        const extraWheels = [...s.extraWheels, { id: newId(), name: '', sectors: labels.map((label) => ({ id: newId(), label })) }];
        return { extraWheels, editWheel: extraWheels.length };
      }),
      removeWheel: (index) => set((s) => (index < 1 ? {} : {
        extraWheels: s.extraWheels.filter((_, k) => k !== index - 1),
        editWheel: Math.min(s.editWheel, s.extraWheels.length - 1),
        lastRemoved: [],
      })),
      renameWheel: (index, name) => set((s) => (index === 0
        ? { mainName: name.slice(0, 30) }
        : { extraWheels: s.extraWheels.map((w, k) => (k === index - 1 ? { ...w, name: name.slice(0, 30) } : w)) })),
      setEditWheel: (index) => set({ editWheel: index }),

      addLabels: (labels) => {
        const s = get();
        const i = activeWheelIndex(s);
        const { sectors, rejected } = addWithLimit(listAt(s, i), labels, newId);
        set(withList(s, i, sectors));
        return rejected;
      },
      updateSector: (id, patch) =>
        set((s) => onActive(s, (list) => list.map((x) => (x.id === id ? { ...x, ...patch, label: (patch.label ?? x.label).slice(0, MAX_LABEL) } : x)))),
      removeSector: (id) => set((s) => onActive(s, (list) => list.filter((x) => x.id !== id))),
      moveSector: (from, to) =>
        set((s) => onActive(s, (list) => {
          const a = list.slice();
          const [m] = a.splice(from, 1);
          if (m) a.splice(to, 0, m);
          return a;
        })),
      shuffle: () => set((s) => onActive(s, (list) => shuffleArr(list))),
      clear: () => set((s) => ({ ...onActive(s, () => []), lastRemoved: [] })),
      removeWinners: (ids) =>
        set((s) => {
          // Переможці можуть бути на різних колесах (режим «Кілька коліс»).
          const removed: Removed[] = [];
          const lists = [s.sectors, ...s.extraWheels.map((w) => w.sectors)];
          lists.forEach((list, wheel) => list.forEach((sector, index) => { if (ids.includes(sector.id)) removed.push({ sector, index, wheel }); }));
          return {
            sectors: s.sectors.filter((x) => !ids.includes(x.id)),
            extraWheels: s.extraWheels.map((w) => ({ ...w, sectors: w.sectors.filter((x) => !ids.includes(x.id)) })),
            lastRemoved: removed,
          };
        }),
      undoRemove: () =>
        set((s) => {
          let patch: Partial<State> = {};
          let cur: State = s;
          const wheels = Array.from(new Set(s.lastRemoved.map((r) => r.wheel ?? 0)));
          for (const w of wheels) {
            const a = listAt(cur, w).slice();
            s.lastRemoved.filter((r) => (r.wheel ?? 0) === w).sort((x, y) => x.index - y.index).forEach(({ sector, index }) => a.splice(Math.min(index, a.length), 0, sector));
            patch = { ...patch, ...withList(cur, w, a.slice(0, 100)) };
            cur = { ...cur, ...patch } as State;
          }
          return { ...patch, lastRemoved: [] };
        }),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      pushHistory: (e) => {
        const id = newId();
        set((s) => ({ history: [{ ...e, id, at: Date.now(), local: true as const }, ...s.history].slice(0, 200) }));
        return id;
      },
      replaceSectors: (list) => set((s) => ({ ...onActive(s, () => list.slice(0, 100).map((x) => ({ id: newId(), label: x.label, ...(x.color ? { color: x.color } : {}) }))), lastRemoved: [] })),
      clearHistory: () => set({ history: [] }),
    }),
    {
      name: 'fortune-wheel-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Історія — лише за сесію (ФВ-30), тому її не зберігаємо.
      partialize: (s) => ({ sectors: s.sectors, settings: s.settings, lastRemoved: s.lastRemoved, extraWheels: s.extraWheels, mainName: s.mainName }),
      // Нові налаштування в нових версіях отримують значення за замовчуванням.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>;
        return { ...current, ...p, settings: { ...current.settings, ...(p.settings ?? {}) } };
      },
    },
  ),
);
