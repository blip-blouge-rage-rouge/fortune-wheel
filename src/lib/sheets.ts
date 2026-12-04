/**
 * Імпорт з Google Sheets за посиланням (ФВ-04).
 * Таблиця має бути відкрита «Усім, хто має посилання» (перегляд) або опублікована в інтернеті.
 * Звичайний /export браузер блокує (CORS), тому для звичайних посилань використовується gviz/tq із CSV,
 * а для «Опублікувати в інтернеті» (/d/e/…) — pub?output=csv.
 */

export type SheetLink = { kind: 'gviz' | 'pub'; url: string };

/** Перетворює посилання на таблицю в адресу CSV, яку можна завантажити з браузера. Повертає null, якщо це не Google Sheets. */
export function sheetCsvUrl(input: string): SheetLink | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.hostname !== 'docs.google.com' || !u.pathname.startsWith('/spreadsheets/')) return null;
  const gid = /(?:^|[#&?])gid=(\d+)/.exec(u.hash + '&' + u.search)?.[1];

  // Опубліковані в інтернеті: /spreadsheets/d/e/<PUB_ID>/pubhtml | /pub
  const pub = /^\/spreadsheets\/d\/e\/([\w-]+)/.exec(u.pathname);
  if (pub) {
    const q = new URLSearchParams({ output: 'csv' });
    if (gid) { q.set('gid', gid); q.set('single', 'true'); }
    return { kind: 'pub', url: `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?${q}` };
  }
  // Звичайні: /spreadsheets/d/<ID>/edit…
  const id = /^\/spreadsheets\/d\/([\w-]{20,})/.exec(u.pathname)?.[1];
  if (!id) return null;
  const q = new URLSearchParams({ tqx: 'out:csv' });
  if (gid) q.set('gid', gid);
  return { kind: 'gviz', url: `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?${q}` };
}

/**
 * Закрита таблиця замість CSV повертає HTML-сторінку входу в Google.
 * Розпізнаємо це, щоб показати зрозумілу підказку про доступ.
 */
export function looksLikeHtml(text: string): boolean {
  return /^\s*<(!doctype|html|head)/i.test(text);
}
