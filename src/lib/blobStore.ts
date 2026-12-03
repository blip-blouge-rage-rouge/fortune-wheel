/**
 * Невелике сховище файлів у IndexedDB: лого, фон, власні звуки (ФВ-26, 27, 51).
 * localStorage для цього не годиться (ліміт ~5 МБ і лише текст).
 */
const DB = 'fortune-wheel';
const STORE = 'blobs';

export type BlobKey = 'logo' | 'background' | 'sound:music' | 'sound:click' | 'sound:fanfare';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => db.close();
  });
}

export const putBlob = (key: BlobKey, blob: Blob) => tx('readwrite', (s) => s.put(blob, key)).then(() => undefined);
export const getBlob = (key: BlobKey) => tx<Blob | undefined>('readonly', (s) => s.get(key) as IDBRequest<Blob | undefined>).catch(() => undefined);
export const deleteBlob = (key: BlobKey) => tx('readwrite', (s) => s.delete(key)).then(() => undefined);

/** Зменшує зображення до maxSize по більшій стороні й стискає (щоб сховище не розросталося). */
export async function shrinkImage(file: Blob, maxSize: number, type: 'image/png' | 'image/jpeg' | 'image/webp', quality = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxSize / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), type, quality));
}
