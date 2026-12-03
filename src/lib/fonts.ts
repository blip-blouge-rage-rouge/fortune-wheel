/** Шрифти для колеса, підписів результату й картинки (ФВ-28). Усі з кирилицею, ліцензія SIL OFL. */
export interface FontDef { id: string; name: string; family: string; weight: number; /** Множник розміру: деякі шрифти візуально більші/менші. */ scale: number }

const SYSTEM = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const FONTS: FontDef[] = [
  { id: 'system', name: 'Системний', family: SYSTEM, weight: 700, scale: 1 },
  { id: 'unbounded', name: 'Unbounded', family: `"FW Unbounded", ${SYSTEM}`, weight: 700, scale: 0.88 },
  { id: 'montserrat', name: 'Montserrat', family: `"FW Montserrat", ${SYSTEM}`, weight: 700, scale: 0.95 },
  { id: 'rubik', name: 'Rubik', family: `"FW Rubik", ${SYSTEM}`, weight: 700, scale: 1 },
  { id: 'comfortaa', name: 'Comfortaa', family: `"FW Comfortaa", ${SYSTEM}`, weight: 700, scale: 0.95 },
  { id: 'oswald', name: 'Oswald', family: `"FW Oswald", ${SYSTEM}`, weight: 700, scale: 1.08 },
  { id: 'pacifico', name: 'Pacifico', family: `"FW Pacifico", ${SYSTEM}`, weight: 400, scale: 0.92 },
  { id: 'press-start', name: 'Press Start 2P', family: `"FW Press Start 2P", ${SYSTEM}`, weight: 400, scale: 0.7 },
  { id: 'caveat', name: 'Caveat', family: `"FW Caveat", ${SYSTEM}`, weight: 700, scale: 1.25 },
];

export const getFont = (id: string | undefined): FontDef => FONTS.find((f) => f.id === id) ?? FONTS[0]!;

/** CSS-шорткат для canvas: `700 24px "FW Rubik", system-ui…` з урахуванням масштабу шрифту. */
export const canvasFont = (f: FontDef, px: number, weight?: number) => `${weight ?? f.weight} ${Math.round(px * f.scale)}px ${f.family}`;

/** Дочекатися завантаження шрифту (з кирилицею), щоб canvas малював не запасним. */
export async function ensureFont(f: FontDef): Promise<void> {
  if (f.id === 'system' || !document.fonts) return;
  try {
    const weights = Array.from(new Set([f.weight, 400]));
    await Promise.all(weights.flatMap((w) => [document.fonts.load(`${w} 24px ${f.family}`, 'AaЇїҐґ'), document.fonts.load(`${w} 24px ${f.family}`, 'Aa')]));
  } catch { /* лишається запасний шрифт */ }
}
