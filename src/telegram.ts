/**
 * Інтеграція з Telegram Mini Apps (ФВ-44, ФВ-48).
 *
 * Офіційний скрипт telegram-web-app.js підвантажується лише тоді, коли сторінку
 * відкрито з Telegram (у адресі є параметри запуску tgWebApp…). У звичайному браузері
 * й офлайн він не потрібен, тож вебверсія від нього не залежить.
 */

interface TgWebApp {
  ready: () => void;
  expand: () => void;
  isVersionAtLeast?: (v: string) => boolean;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  colorScheme?: 'light' | 'dark';
  initDataUnsafe?: { user?: { language_code?: string }; start_param?: string };
  platform?: string;
}

declare global {
  interface Window { Telegram?: { WebApp?: TgWebApp } }
}

const SCRIPT = 'https://telegram.org/js/telegram-web-app.js';
const FLAG = 'fw-telegram-launch';

/** Чи відкрито застосунок як Mini App. Параметри запуску є в хеші адреси при старті. */
export function isTelegramLaunch(): boolean {
  try {
    if (/tgWebApp(Data|Platform|Version)=/.test(location.hash)) {
      sessionStorage.setItem(FLAG, '1');
      return true;
    }
    return sessionStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Telegram?.WebApp) return resolve();
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('telegram-web-app.js'));
    document.head.appendChild(s);
  });
}

export async function initTelegram(bg: string): Promise<TgWebApp | null> {
  if (!isTelegramLaunch()) return null;
  try {
    await loadScript();
  } catch {
    return null;
  }
  const tg = window.Telegram?.WebApp;
  if (!tg) return null;
  tg.ready();
  tg.expand();
  applyTelegramLanguage(tg.initDataUnsafe?.user?.language_code);
  // Щоб жест прокрутки під час обертання не згортав застосунок (Bot API 7.7+).
  if (tg.isVersionAtLeast?.('7.7')) tg.disableVerticalSwipes?.();
  applyTelegramColors(bg);
  return tg;
}

/**
 * Мова з налаштувань Telegram (на iPhone браузер у Telegram часто повідомляє англійську).
 * Застосовується, лише доки користувач сам не перемкнув мову.
 */
let langHandler: ((code: string) => void) | null = null;
let pendingLang: string | undefined;
export function onTelegramLanguage(fn: (code: string) => void): void {
  langHandler = fn;
  if (pendingLang) fn(pendingLang);
}
function applyTelegramLanguage(code: string | undefined): void {
  if (!code) return;
  pendingLang = code;
  langHandler?.(code);
}

export function applyTelegramColors(bg: string): void {
  const tg = window.Telegram?.WebApp;
  if (!tg?.isVersionAtLeast?.('6.1')) return;
  tg.setHeaderColor?.(bg);
  tg.setBackgroundColor?.(bg);
}
