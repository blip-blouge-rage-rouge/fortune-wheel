import { useEffect, useId, useRef, useState } from 'react';
import { useStore } from '../store';
import { DICTS } from '../i18n';
import { GUIDE } from '../guide';

/**
 * Довідка «Як користуватися» з гортанням сторінок: свайп, стрілки ← →, кнопки, крапки.
 * Відкривається при запуску, доки користувач не позначить «Більше не показувати при запуску».
 */
export function GuideDialog({ onClose }: { onClose: () => void }) {
  const { settings, setSettings } = useStore();
  const t = DICTS[settings.lang];
  const pages = GUIDE[settings.lang];
  const [i, setI] = useState(0);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const last = i === pages.length - 1;
  const page = pages[i]!;

  useEffect(() => { box.current?.focus(); }, []);
  const go = (d: number) => setI((v) => Math.max(0, Math.min(pages.length - 1, v + d)));

  return (
    <div className="result-backdrop" onClick={onClose}>
      <div ref={box} tabIndex={-1} className="modal guide" role="dialog" aria-modal="true" aria-labelledby={id}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
          else if (e.key === 'Escape') onClose();
        }}
        onTouchStart={(e) => { const p = e.touches[0]; if (p) touch.current = { x: p.clientX, y: p.clientY }; }}
        onTouchEnd={(e) => {
          const s = touch.current, p = e.changedTouches[0];
          touch.current = null;
          if (!s || !p) return;
          const dx = p.clientX - s.x, dy = p.clientY - s.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
        }}>
        <div className="modal-head">
          <span className="guide-count">{t.guidePage(i + 1, pages.length)}</span>
          <button className="icon-btn" onClick={onClose} aria-label={t.close}>×</button>
        </div>

        <div className="guide-page" key={i} aria-live="polite">
          <div className="guide-icon" aria-hidden="true">{page.icon}</div>
          <h2 id={id}>{page.title}</h2>
          {page.blocks.map((b, k) =>
            'p' in b ? <p key={k}>{b.p}</p>
              : 'list' in b ? <ul key={k}>{b.list.map((x, j) => <li key={j}>{x}</li>)}</ul>
                : <table key={k} className="guide-keys"><tbody>{b.keys.map(([key, what], j) => (
                  <tr key={j}><td><kbd>{key}</kbd></td><td>{what}</td></tr>
                ))}</tbody></table>,
          )}
        </div>

        <div className="guide-dots" role="tablist" aria-label={t.guide}>
          {pages.map((p, k) => (
            <button key={k} role="tab" aria-selected={k === i} aria-label={`${k + 1}. ${p.title}`} className={`dot ${k === i ? 'on' : ''}`} onClick={() => setI(k)} />
          ))}
        </div>

        <div className="guide-nav">
          <button className="btn ghost" onClick={() => go(-1)} disabled={i === 0}>← {t.back}</button>
          {last
            ? <button className="btn" onClick={onClose}>{t.start}</button>
            : <button className="btn" onClick={() => go(1)}>{t.next} →</button>}
        </div>
        <label className="inline guide-hide">
          <input type="checkbox" checked={!settings.showGuide} onChange={(e) => setSettings({ showGuide: !e.target.checked })} />
          {t.dontShowGuide}
        </label>
      </div>
    </div>
  );
}
