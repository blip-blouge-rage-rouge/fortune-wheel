/** Палітри секторів (ФВ-24, ФВ-25). */

export type ThemeName = 'dark' | 'light';

export interface Palette {
  id: string;
  name: { uk: string; en: string };
  colors: string[];
}

export const PALETTES: Palette[] = [
  { id: 'neon', name: { uk: 'Неон', en: 'Neon' }, colors: ['#7b2ff7', '#f107a3', '#00b4d8', '#00c48c', '#ff9f1c', '#ff3864', '#4361ee', '#b5179e'] },
  { id: 'synthwave', name: { uk: 'Синтвейв', en: 'Synthwave' }, colors: ['#ff2a6d', '#05d9e8', '#d300c5', '#ff6c11', '#7700a6', '#00b3a4'] },
  { id: 'candy', name: { uk: 'Цукерки', en: 'Candy' }, colors: ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#9b5de5', '#f15bb5', '#00bbf9', '#fee440'] },
  { id: 'ocean', name: { uk: 'Океан', en: 'Ocean' }, colors: ['#03045e', '#0077b6', '#00b4d8', '#48cae4', '#023e8a', '#0096c7'] },
  { id: 'sunset', name: { uk: 'Захід сонця', en: 'Sunset' }, colors: ['#f72585', '#b5179e', '#7209b7', '#ff7b00', '#ff9e00', '#e85d04'] },
  { id: 'mono', name: { uk: 'Монохром', en: 'Monochrome' }, colors: ['#2b2d42', '#8d99ae', '#4a4e69', '#c9ada7', '#22223b', '#9a8c98'] },
];

export function getPalette(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0]!;
}

/** Кольори секторів так, щоб перший і останній не збігалися. */
export function sectorColors(count: number, palette: Palette, custom: (string | undefined)[]): string[] {
  const c = palette.colors;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    let col = c[i % c.length]!;
    if (i === count - 1 && count > 1 && col === out[0] && c.length > 2) col = c[(i + 1) % c.length]!;
    out.push(custom[i] ?? col);
  }
  return out;
}

/** Відносна яскравість за WCAG. */
export function luminance(hex: string): number {
  const v = hex.replace('#', '');
  const n = v.length === 3 ? v.split('').map((ch) => ch + ch).join('') : v;
  const rgb = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Колір тексту з найкращим контрастом до фону сектору. */
export function textOn(bg: string): string {
  return contrast(bg, '#ffffff') >= contrast(bg, '#0b0614') ? '#ffffff' : '#0b0614';
}
