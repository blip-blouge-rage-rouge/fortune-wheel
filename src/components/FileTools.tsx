import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { selectActiveSectors, useStore, type Mode, type PointerShape } from '../store';
import { DICTS } from '../i18n';
import { Modal } from './Modal';
import { columnValues, guessColumn, guessHeader, makeWheelFile, parseWheelFile, shareUrl, tableFromCsv, normalizeTable, type Table, type WheelFile } from '../lib/io';
import { parseList, MAX_SECTORS } from '../lib/wheel';
import { looksLikeHtml, sheetCsvUrl } from '../lib/sheets';
import { saveBlob } from '../lib/save';
import { isIOS, openExternal } from '../telegram';

type Dialog =
  | { kind: 'table'; name: string; table: Table }
  | { kind: 'wheel'; file: WheelFile }
  | { kind: 'share' }
  | { kind: 'sheet' }
  | null;


/** Імпорт CSV/XLSX/JSON, експорт у файл і «Поділитися» (ФВ-03, 31, 32, 33). */
export function FileTools({ disabled }: { disabled: boolean }) {
  const { settings, addLabels, replaceSectors, setSettings } = useStore();
  const sectors = useStore(selectActiveSectors);
  const t = DICTS[settings.lang];
  const input = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState('');

  const onFile = async (file: File) => {
    setError('');
    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    try {
      if (ext === 'json') {
        const r = parseWheelFile(await file.text());
        if (!r.ok) return setError(t.fileError[r.error]);
        return setDialog({ kind: 'wheel', file: r.value });
      }
      if (ext === 'xls') return setError(t.fileError.xls);
      let table: Table;
      if (ext === 'xlsx') {
        const { readSheet } = await import('read-excel-file/browser'); // завантажується лише за потреби
        table = normalizeTable(await readSheet(file));
      } else if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
        table = tableFromCsv(await file.text());
      } else return setError(t.fileError.unsupported);
      if (table.length === 0) return setError(t.fileError.empty);
      setDialog({ kind: 'table', name: file.name, table });
    } catch {
      setError(t.fileError.read);
    }
  };

  const exportFile = async () => {
    setError('');
    const file = makeWheelFile(sectors, {
      paletteId: settings.paletteId, mode: settings.mode, winners: settings.winners,
      removeAfterWin: settings.removeAfterWin, durationSec: settings.durationSec, multiOrder: settings.multiOrder,
      fontId: settings.fontId, pointer: settings.pointer,
      ...(settings.background.kind === 'color' ? { backgroundColor: settings.background.color } : {}),
    });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const outcome = await saveBlob(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), `koleso-${stamp}.json`, t.appName);
    if (outcome === 'preview') setError(t.fileTelegramMobile);
  };

  return (
    <>
      <div className="file-tools">
        <button className="btn ghost" onClick={() => input.current?.click()} disabled={disabled} title={t.importHint}>⇪ {t.importFile}</button>
        <button className="btn ghost" onClick={() => { setError(''); setDialog({ kind: 'sheet' }); }} disabled={disabled}>▦ {t.googleSheets}</button>
        <button className="btn ghost" onClick={() => void exportFile()} disabled={sectors.length === 0}>⇩ {t.exportFile}</button>
        <button className="btn ghost" onClick={() => setDialog({ kind: 'share' })} disabled={sectors.length === 0}>⤴ {t.share}</button>
        <input ref={input} type="file" hidden accept=".csv,.txt,.tsv,.xlsx,.xls,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onFile(f); }} />
      </div>
      <p className="muted small">{t.importHint}</p>
      {error && <p className="error" role="alert">{error}</p>}

      {dialog?.kind === 'table' && (
        <TableImport name={dialog.name} table={dialog.table} onClose={() => setDialog(null)}
          onAdd={(labels) => { addLabels(labels); setDialog(null); }}
          onReplace={(labels) => { replaceSectors(labels.map((label) => ({ label }))); setDialog(null); }} />
      )}

      {dialog?.kind === 'wheel' && (
        <Modal title={t.wheelFileTitle} onClose={() => setDialog(null)}>
          <p>{t.wheelFileText(dialog.file.sectors.length)}</p>
          <div className="row-between">
            <button className="btn ghost" onClick={() => setDialog(null)}>{t.cancel}</button>
            <button className="btn" onClick={() => {
              replaceSectors(dialog.file.sectors);
              const { backgroundColor, pointer, mode, ...s } = dialog.file.settings;
              setSettings({
                ...s,
                mode: (mode as Mode | undefined) ?? settings.mode,
                ...(pointer ? { pointer: pointer as PointerShape } : {}),
                ...(backgroundColor ? { background: { kind: 'color' as const, color: backgroundColor } } : {}),
              });
              setDialog(null);
            }}>{t.replaceAll}</button>
          </div>
        </Modal>
      )}

      {dialog?.kind === 'share' && <ShareDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'sheet' && <SheetDialog onClose={() => setDialog(null)} onLoaded={(table) => setDialog({ kind: 'table', name: 'Google Sheets', table })} />}
    </>
  );
}

function TableImport({ name, table, onClose, onAdd, onReplace }: { name: string; table: Table; onClose: () => void; onAdd: (l: string[]) => void; onReplace: (l: string[]) => void }) {
  const { settings } = useStore();
  const sectors = useStore(selectActiveSectors);
  const t = DICTS[settings.lang];
  const [col, setCol] = useState(() => guessColumn(table));
  const [header, setHeader] = useState(() => guessHeader(table, guessColumn(table)));
  const [dedupe, setDedupe] = useState(true);
  const width = table[0]?.length ?? 0;
  const values = useMemo(() => parseList(columnValues(table, col, header).join('\n'), { dedupe }), [table, col, header, dedupe]);
  const overflowAdd = Math.max(0, sectors.length + values.length - MAX_SECTORS);
  const overflowReplace = Math.max(0, values.length - MAX_SECTORS);
  const colName = (c: number) => (header && table[0]?.[c]) || `${t.column} ${String.fromCharCode(65 + c)}`;

  return (
    <Modal title={`${t.importTitle}: ${name}`} onClose={onClose} wide>
      {width > 1 && (
        <label className="field">
          <span className="field-label">{t.column}</span>
          <select value={col} onChange={(e) => { const c = Number(e.target.value); setCol(c); setHeader(guessHeader(table, c)); }}>
            {Array.from({ length: width }, (_, c) => <option key={c} value={c}>{colName(c)}</option>)}
          </select>
        </label>
      )}
      <label className="inline"><input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> {t.firstRowHeader}</label>
      <label className="inline"><input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> {t.dedupe}</label>
      <p className="field-label" style={{ marginTop: 12 }}>{t.preview} · {t.found(values.length)}</p>
      <ol className="preview">
        {values.slice(0, 8).map((v, i) => <li key={i}>{v}</li>)}
        {values.length > 8 && <li className="muted">…</li>}
      </ol>
      {overflowAdd > 0 && <p className="warn">{t.addLimit(MAX_SECTORS - sectors.length, values.length)}</p>}
      {overflowReplace > 0 && <p className="warn">{t.replaceLimit(values.length)}</p>}
      <div className="row-between wrap">
        <button className="btn ghost" onClick={onClose}>{t.cancel}</button>
        <div className="btn-group">
          <button className="btn ghost" disabled={values.length === 0} onClick={() => onReplace(values)}>{t.replaceAll}</button>
          <button className="btn" disabled={values.length === 0 || sectors.length >= MAX_SECTORS} onClick={() => onAdd(values)}>{t.addToCurrent}</button>
        </div>
      </div>
    </Modal>
  );
}

function ShareDialog({ onClose }: { onClose: () => void }) {
  const { settings } = useStore();
  const sectors = useStore(selectActiveSectors);
  const t = DICTS[settings.lang];
  const qr = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const [qrImg, setQrImg] = useState<string | null>(null);
  useEffect(() => () => { if (qrImg) URL.revokeObjectURL(qrImg); }, [qrImg]);
  const url = useMemo(() => shareUrl(location.href.split('#')[0]!, { sectors, paletteId: settings.paletteId }), [sectors, settings.paletteId]);

  useEffect(() => {
    if (qr.current) void QRCode.toCanvas(qr.current, url, { width: 300, margin: 2, errorCorrectionLevel: 'L', color: { dark: '#0b0614', light: '#ffffff' } });
  }, [url]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { (document.getElementById('share-url') as HTMLInputElement | null)?.select(); }
  };

  return (
    <Modal title={t.shareTitle} onClose={onClose}>
      <p className="muted">{t.shareHint}</p>
      <div className="add-row">
        <input id="share-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t.shareTitle} />
        <button className="btn" onClick={() => void copy()}>{copied ? t.copied : t.copy}</button>
      </div>
      <div className="qr-box">
        <canvas ref={qr} aria-label="QR" hidden={!!qrImg} />
        {qrImg && <img src={qrImg} alt="QR" width={300} height={300} />}
      </div>
      {qrImg && (
        <>
          <p className="muted small">{t.qrSaveHint}</p>
          <button className="btn ghost" onClick={() => openExternal(url)}>{isIOS() ? t.openInSafari : t.openInBrowser}</button>
        </>
      )}
      <div className="row-between">
        <button className="btn ghost" onClick={onClose}>{t.close}</button>
        <button className="btn ghost" onClick={() => qr.current?.toBlob((b) => {
          if (!b) return;
          void saveBlob(b, 'koleso-qr.png', t.appName).then((o) => { if (o === 'preview') setQrImg(URL.createObjectURL(b)); });
        })}>{t.downloadQr}</button>
      </div>
    </Modal>
  );
}

/** Імпорт з Google Таблиць (ФВ-04): посилання → CSV → той самий перегляд, що й для файлів. */
function SheetDialog({ onClose, onLoaded }: { onClose: () => void; onLoaded: (t: Table) => void }) {
  const { settings } = useStore();
  const t = DICTS[settings.lang];
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    const link = sheetCsvUrl(url);
    if (!link) return setError(t.sheetBadUrl);
    setBusy(true);
    try {
      const res = await fetch(link.url, { credentials: 'omit' });
      const text = await res.text();
      if (!res.ok || looksLikeHtml(text)) return setError(t.sheetPrivate);
      const table = tableFromCsv(text);
      if (table.length === 0) return setError(t.fileError.empty);
      onLoaded(table);
    } catch {
      setError(t.sheetNetwork);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t.sheetTitle} onClose={onClose}>
      <p className="muted">{t.sheetHint}</p>
      <form className="add-row" onSubmit={(e) => { e.preventDefault(); void load(); }}>
        <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label={t.sheetUrl} autoFocus />
        <button className="btn" type="submit" disabled={busy || !url.trim()}>{busy ? t.sheetLoading : t.sheetLoad}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </Modal>
  );
}
