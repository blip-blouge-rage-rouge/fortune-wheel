import { useMemo, useState } from 'react';
import { allWheels, activeWheelIndex, MAX_WHEELS, selectActiveSectors, useStore } from '../store';
import { DICTS } from '../i18n';
import { MAX_LABEL, MAX_SECTORS, parseList } from '../lib/wheel';
import { getPalette, sectorColors } from '../lib/palettes';
import { FileTools } from './FileTools';
import { TemplatesDialog } from './TemplatesDialog';
import { detectTemplate } from '../lib/templates';

/** Керування секторами (ФВ-01, 02, 07, 08, 25). */
export function SectorEditor({ disabled }: { disabled: boolean }) {
  const { settings, addLabels, updateSector, removeSector, moveSector, shuffle, clear, addWheel, removeWheel, renameWheel, setEditWheel } = useStore();
  const sectors = useStore(selectActiveSectors);
  // Окремі стабільні значення зі сховища: новий масив у селекторі викликав би безкінечне перемальовування.
  const main = useStore((s) => s.sectors);
  const extraWheels = useStore((s) => s.extraWheels);
  const mainName = useStore((s) => s.mainName);
  const wheels = useMemo(() => allWheels({ sectors: main, extraWheels, mainName }), [main, extraWheels, mainName]);
  const active = useStore((s) => activeWheelIndex(s));
  const multi = settings.mode === 'multiwheel';
  const t = DICTS[settings.lang];
  const [one, setOne] = useState('');
  const [bulk, setBulk] = useState('');
  const [dedupe, setDedupe] = useState(true);
  const [msg, setMsg] = useState('');
  const [tplOpen, setTplOpen] = useState(false);
  const onWheel = useMemo(() => detectTemplate(sectors.map((s) => s.label)), [sectors]);
  const colors = sectorColors(sectors.length, getPalette(settings.paletteId), sectors.map((s) => s.color));

  const add = (labels: string[]) => {
    const rejected = addLabels(labels);
    setMsg(rejected > 0 ? t.limitReached(rejected) : '');
  };

  return (
    <details className="card" open>
      <summary>
        {t.sectors} <span className={`counter ${sectors.length >= MAX_SECTORS ? 'full' : ''}`}>{sectors.length}/{MAX_SECTORS}</span>
      </summary>

 {multi && (
        <div className="wheel-tabs">
          <div className="tabs" role="tablist" aria-label={t.modeMultiWheel}>
            {wheels.map((w, i) => (
              <button key={w.id} role="tab" aria-selected={active === i} className={`tab ${active === i ? 'on' : ''}`} onClick={() => setEditWheel(i)} disabled={disabled}>
                {w.name || t.wheelName(i + 1)} <span className="muted small">{w.sectors.length}</span>
              </button>
            ))}
            {wheels.length < MAX_WHEELS && (
              <button className="tab add" onClick={() => addWheel(Array.from({ length: 4 }, (_, k) => `${t.wheelName(wheels.length + 1)} · ${k + 1}`))} disabled={disabled}>+ {t.addWheel}</button>
            )}
          </div>
          <div className="add-row">
            <input value={wheels[active]?.name ?? ''} maxLength={30} placeholder={`${t.wheelNamePh}: ${t.wheelName(active + 1)}`} aria-label={t.wheelNamePh}
              onChange={(e) => renameWheel(active, e.target.value)} disabled={disabled} />
            {active > 0 && <button className="icon-btn danger" title={t.removeWheel} aria-label={t.removeWheel} disabled={disabled}
              onClick={() => { if (confirm(`${t.removeWheel}?`)) removeWheel(active); }}>🗑</button>}
          </div>
        </div>
      )}

      <form className="add-row" onSubmit={(e) => { e.preventDefault(); const v = one.trim(); if (v) { add([v]); setOne(''); } }}>
        <input value={one} onChange={(e) => setOne(e.target.value)} maxLength={MAX_LABEL} placeholder={t.addPlaceholder} disabled={disabled} aria-label={t.addPlaceholder} />
        <button type="submit" className="btn" disabled={disabled || !one.trim()}>{t.add}</button>
      </form>

      <button className="btn ghost tpl-open" onClick={() => setTplOpen(true)} disabled={disabled}>✦ {t.templates}</button>
      {onWheel && (
        <p className="tpl-badge" role="status">
          ✦ {t.templateOnWheel}: <strong>{onWheel.template.name[settings.lang]}</strong>{onWheel.template.hasCount ? ` (1–${onWheel.n})` : ''}
        </p>
      )}
      {tplOpen && <TemplatesDialog onClose={() => setTplOpen(false)} />}

      <details className="sub">
        <summary>{t.pasteList}</summary>
        <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={5} placeholder={t.pastePlaceholder} disabled={disabled} aria-label={t.pasteList} />
        <div className="row-between">
          <label className="inline"><input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> {t.dedupe}</label>
          <button className="btn" disabled={disabled || !bulk.trim()} onClick={() => { add(parseList(bulk, { dedupe })); setBulk(''); }}>{t.addAll}</button>
        </div>
      </details>

      {msg && <p className="error" role="status">{msg}</p>}

      <ul className="sector-list">
        {sectors.map((s, i) => (
          <li key={s.id}>
            <input type="color" value={colors[i]} onChange={(e) => updateSector(s.id, { color: e.target.value })} disabled={disabled} aria-label={`${t.color}: ${s.label}`} />
            <input className="label-input" value={s.label} maxLength={MAX_LABEL} onChange={(e) => updateSector(s.id, { label: e.target.value })} disabled={disabled} aria-label={`${i + 1}`} />
            <button className="icon-btn" onClick={() => moveSector(i, i - 1)} disabled={disabled || i === 0} aria-label="↑">↑</button>
            <button className="icon-btn" onClick={() => moveSector(i, i + 1)} disabled={disabled || i === sectors.length - 1} aria-label="↓">↓</button>
            <button className="icon-btn danger" onClick={() => removeSector(s.id)} disabled={disabled} aria-label={`${t.remove}: ${s.label}`}>×</button>
          </li>
        ))}
      </ul>

      <div className="row-between">
        <button className="btn ghost" onClick={shuffle} disabled={disabled || sectors.length < 2}>{t.shuffle}</button>
        <button className="btn ghost danger" onClick={() => { if (confirm(t.clearConfirm)) clear(); }} disabled={disabled || sectors.length === 0}>{t.clear}</button>
      </div>
      <hr className="sep" />
      <FileTools disabled={disabled} />
    </details>
  );
}
