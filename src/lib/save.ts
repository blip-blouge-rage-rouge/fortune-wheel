/**
 * Збереження файлів (картинка результату, QR, файл колеса).
 *
 * У Telegram на телефоні «завантаження» через <a download> не працює: вбудований браузер
 * просто відкриває файл поверх застосунку, і повернутися назад можна лише закривши бота.
 * Тому там спершу пробуємо системне меню «Поділитися», а якщо його немає — показуємо
 * картинку всередині застосунку (її можна зберегти довгим натисканням).
 */
import { isTelegramLaunch } from '../telegram';

export type SaveOutcome = 'shared' | 'downloaded' | 'aborted' | 'preview';

/** Telegram на телефоні чи планшеті (там немає звичайних завантажень). */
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
 * На телефоні — меню «Поділитися» з файлом; у Telegram на телефоні без нього — 'preview'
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
  if (tgMobile) return 'preview';
  downloadBlob(blob, filename);
  return 'downloaded';
}
