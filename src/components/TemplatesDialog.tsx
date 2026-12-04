import { useMemo, useState } from 'react';
import { selectActiveSectors, useStore } from '../store';
import { DICTS } from '../i18n';
import { Modal } from './Modal';
import { detectTemplate, TEMPLATES } from '../lib/templates';
import { MAX_SECTORS } from '../lib/wheel';

/** Вибір готового шаблону (ФВ-05): замінити сектори або додати до поточних. */
export function TemplatesDialog({ onClose }: { onClose: () => void }) {
  const { settings, addLabels, replaceSectors } = useStore();
  const sectors = useStore(selectActiveSectors);
  const t = DICTS[settings.lang];
  const current = useMemo(() => detectTemplate(sectors.map((s) => s.label)), [sectors]);
  const [id, setId] = useState(current?.template.id ?? TEMPLATES[0]!.id);
  const [n, setN] = useState(current?.template.hasCount ? current.n : 20);
  const tpl = TEMPLATES.find((x) => x.id === id)!;
  const items = useMemo(() => tpl.items(settings.lang, n), [tpl, settings.lang, n]);
  const overflow = Math.max(0, sectors.length + items.length - MAX_SECTORS);

  return (
    <Modal title={t.templates} onClose={onClose} wide>
      <div className="tpl-grid" role="radiogroup" aria-label={t.templates}>
        {TEMPLATES.map((x) => (
          <button key={x.id} role="radio" aria-checked={id === x.id} className={`tpl ${id === x.id ? 'on' : ''}`} onClick={() => setId(x.id)}>
            {id === x.id && <span className="tpl-check" aria-hidden="true">✓</span>}
            <strong>{x.name[settings.lang]}</strong>
            <span className="muted small">{x.description[settings.lang]}</span>
            {current?.template.id === x.id && <span className="tpl-now">● {t.onWheelNow}</span>}
          </button>
        ))}
      </div>
      {tpl.hasCount && (
        <label className="field row">
          <span className="field-label">{t.howMany}</span>
          <input type="number" min={2} max={100} value={n} onChange={(e) => setN(Math.max(2, Math.min(100, Number(e.target.value) || 2)))} />
        </label>
      )}
      <p className="field-label" style={{ marginTop: 10 }}>✓ {tpl.name[settings.lang]} · {t.preview} · {t.found(items.length)}</p>
      <ol className="preview">
        {items.slice(0, 8).map((v, i) => <li key={i}>{v}</li>)}
        {items.length > 8 && <li className="muted">…</li>}
      </ol>
      {overflow > 0 && <p className="warn">{t.addLimit(MAX_SECTORS - sectors.length, items.length)}</p>}
      <div className="row-between wrap">
        <button className="btn ghost" onClick={onClose}>{t.cancel}</button>
        <div className="btn-group">
          <button className="btn ghost" disabled={sectors.length >= MAX_SECTORS} onClick={() => { addLabels(items); onClose(); }}>{t.addToCurrent}</button>
          <button className="btn" onClick={() => { replaceSectors(items.map((label) => ({ label }))); onClose(); }}>{t.replaceAll}</button>
        </div>
      </div>
    </Modal>
  );
}
