/**
 * Збереження файлів (картинка результату, QR, файл колеса).
 *
 * У Telegram «завантаження» через <a download> не працює: на телефоні файл відкривається
 * поверх застосунку (назад — лише закривши бота), у Telegram Desktop не відбувається нічого.
 * Тому там спершу пробуємо системне меню «Поділитися», а якщо його немає — 'preview':
 * застосунок показує вміст у своєму вікні й пропонує відкрити його в браузері.
 */
import { isTelegramLaunch } from '../telegram';

export type SaveOutcome = 'shared' | 'downloaded' | 'aborted' | 'preview';

/** Будь-який Telegram (телефон, комп'ютер): звичайних завантажень там немає. */
export function noDownloads(): boolean {
  return isTelegramLaunch();
}

/** Telegram на телефоні чи планшеті. */
export function isTelegramMobile(): boolean {
  if (!isTelegramLaunch()) return false;
  const p = window.Telegram?.WebApp?.platform;
  if (p) return p === 'ios' || p === 'android' || p === 'android_x';
  return !!window.matchMedia?.('(pointer: coarse)').matches;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * На телефоні — меню «Поділитися» з файлом; у Telegram без нього — 'preview'
 * (показати вміст у застосунку); в інших випадках — звичайне завантаження.
 */
export async function saveBlob(blob: Blob, filename: string, title: string): Promise<SaveOutcome> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const tgMobile = isTelegramMobile();
  const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
  if ((coarse || tgMobile) && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title }); return 'shared'; }
    catch (e) {
      if ((e as Error).name === 'AbortError') return 'aborted';
      // NotAllowedError тощо — далі запасний шлях.
    }
  }
  if (noDownloads()) return 'preview';
  downloadBlob(blob, filename);
  return 'downloaded';
}
