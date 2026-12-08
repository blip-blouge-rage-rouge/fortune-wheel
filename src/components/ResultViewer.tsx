import { useEffect, useState } from 'react';
import { DICTS } from '../i18n';
import { decodeResult, type ResultSnapshot } from '../lib/resultLink';
import { drawResultImage, toPng } from '../lib/resultImage';
import { renderStaticWheel } from '../lib/wheelDraw';
import { ensureFont, getFont } from '../lib/fonts';
import { saveBlob } from '../lib/save';

/**
 * Окрема сторінка #img=… : відтворює картинку результату з посилання,
 * яке відкрив Telegram у зовнішньому браузері, і дає її зберегти.
 */
export function ResultViewer({ code }: { code: string }) {
  const [snap] = useState<ResultSnapshot | null>(() => decodeResult(code));
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(!snap);
  const lang = snap?.lang ?? (navigator.language.startsWith('uk') ? 'uk' : 'en');
  const t = DICTS[lang];
  const base = location.href.split('#')[0]!;

  useEffect(() => {
    document.documentElement.dataset.theme = snap?.theme ?? 'dark';
    document.documentElement.lang = lang;
    document.title = t.viewerTitle;
  }, [snap, lang, t]);

  useEffect(() => {
    if (!snap) return;
    let alive = true;
    let made: string | null = null;
    (async () => {
      const font = getFont(snap.fontId);
      await ensureFont(font);
      const canvases = await Promise.all(snap.wheels.map((w) => renderStaticWheel(w, 1000, snap.theme, snap.fontId, snap.pointer)));
      const img = await drawResultImage({
        kind: snap.kind, theme: snap.theme, appName: snap.appName, kicker: snap.kicker, winners: snap.winners,
        firstPlace: snap.firstPlace, footer: snap.footer, font, teams: snap.teams, pairs: snap.pairs,
        wheel: canvases[0]!, wheels: snap.pairs ? canvases : undefined, background: snap.background,
      });
      const blob = await toPng(img);
      if (!alive) return;
      made = URL.createObjectURL(blob);
      setPng({ blob, url: made });
    })().catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [snap]);

  return (
    <div className="viewer">
      <h1 className="viewer-title">{t.viewerTitle}</h1>
      {failed && <p className="error" role="alert">{t.viewerBad}</p>}
      {!failed && !png && <p className="muted">…</p>}
      {png && snap && (
        <>
          <img className="img-preview viewer-img" src={png.url} alt={t.viewerTitle} />
          <button className="spin-btn" onClick={() => void saveBlob(png.blob, `koleso-${snap.kind}.png`, snap.appName)}>{t.viewerSave}</button>
          <p className="muted small">{t.viewerHint}</p>
          <p className="muted small">{t.viewerNote}</p>
        </>
      )}
      <a className="btn ghost" href={base}>{t.viewerOpenWheel}</a>
    </div>
  );
}
