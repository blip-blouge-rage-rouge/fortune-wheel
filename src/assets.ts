/**
 * Користувацькі файли оформлення в пам'яті: лого (для canvas) і фон (object URL).
 * Зберігаються в IndexedDB (src/lib/blobStore.ts) і підвантажуються при старті.
 */
import { create } from 'zustand';
import { deleteBlob, getBlob, putBlob, shrinkImage } from './lib/blobStore';

interface Assets {
  logo: HTMLImageElement | null;
  bgUrl: string | null;
  loaded: boolean;
  load: () => Promise<void>;
  setLogo: (file: File) => Promise<void>;
  clearLogo: () => Promise<void>;
  setBackground: (file: File) => Promise<void>;
  clearBackground: () => Promise<void>;
}

function toImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = URL.createObjectURL(blob);
  });
}

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export const useAssets = create<Assets>()((set, get) => ({
  logo: null,
  bgUrl: null,
  loaded: false,
  load: async () => {
    const [logo, bg] = await Promise.all([getBlob('logo'), getBlob('background')]);
    set({
      logo: logo ? await toImage(logo).catch(() => null) : null,
      bgUrl: bg ? URL.createObjectURL(bg) : null,
      loaded: true,
    });
  },
  setLogo: async (file) => {
    const blob = await shrinkImage(file, 512, 'image/png');
    await putBlob('logo', blob);
    const prev = get().logo;
    if (prev) URL.revokeObjectURL(prev.src);
    set({ logo: await toImage(blob) });
  },
  clearLogo: async () => {
    await deleteBlob('logo');
    const prev = get().logo;
    if (prev) URL.revokeObjectURL(prev.src);
    set({ logo: null });
  },
  setBackground: async (file) => {
    const blob = await shrinkImage(file, 1920, 'image/jpeg', 0.85);
    await putBlob('background', blob);
    const prev = get().bgUrl;
    if (prev) URL.revokeObjectURL(prev);
    set({ bgUrl: URL.createObjectURL(blob) });
  },
  clearBackground: async () => {
    await deleteBlob('background');
    const prev = get().bgUrl;
    if (prev) URL.revokeObjectURL(prev);
    set({ bgUrl: null });
  },
}));
