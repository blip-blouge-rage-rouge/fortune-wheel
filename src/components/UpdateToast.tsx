import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { useStore } from '../store';
import { DICTS } from '../i18n';

/** Реєструє service worker (ФВ-48) і повідомляє про офлайн-готовність та нову версію. */
export function UpdateToast({ busy }: { busy: boolean }) {
  const lang = useStore((s) => s.settings.lang);
  const t = DICTS[lang];
  const [offlineReady, setOfflineReady] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const update = useRef<((reload?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    update.current = registerSW({
      immediate: true,
      onOfflineReady: () => { setOfflineReady(true); setTimeout(() => setOfflineReady(false), 5000); },
      onNeedRefresh: () => setNeedRefresh(true),
    });
  }, []);

  if (needRefresh && !busy) {
    return (
      <div className="toast" role="status">
        <span>{t.newVersion}</span>
        <button className="btn" onClick={() => void update.current?.(true)}>{t.reload}</button>
        <button className="icon-btn" onClick={() => setNeedRefresh(false)} aria-label={t.close}>×</button>
      </div>
    );
  }
  if (offlineReady) return <div className="toast" role="status"><span>{t.offlineReady}</span></div>;
  return null;
}
