import { useStore } from '../store';
import { DICTS } from '../i18n';

/** Історія за сесію (ФВ-30). */
export function HistoryList() {
  const { history, settings, clearHistory } = useStore();
  const t = DICTS[settings.lang];
  const fmt = new Intl.DateTimeFormat(settings.lang === 'uk' ? 'uk-UA' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const modeName = { classic: t.modeClassic, yesno: t.modeYesNo, multi: t.modeMulti, teams: t.modeTeams, multiwheel: t.modeMultiWheel } as const;

  return (
    <details className="card">
      <summary>{t.history} <span className="counter">{history.length}</span></summary>
      {history.length === 0 ? <p className="muted">{t.historyEmpty}</p> : (
        <>
          <ol className="history">
            {history.map((h) => (
              <li key={h.id}>
                <div className="history-top">
                  <time>{fmt.format(h.at)}</time>
                  <span className="tag">{modeName[h.mode]}{h.variant ? ` · ${h.variant === 'last' ? t.variantLast : t.variantFirst}` : ''}</span>
                </div>
                <div className="history-res">{h.mode === 'teams' || h.mode === 'multiwheel' ? h.results.join(' · ') : h.results.length > 1 ? h.results.map((r, k) => `${k + 1}. ${r}`).join('  ') : h.results[0]}</div>
                <div className="history-meta">{t.spinId}: {h.id} · {t.localCheck}</div>
              </li>
            ))}
          </ol>
          <button className="btn ghost" onClick={clearHistory}>{t.clearHistory}</button>
        </>
      )}
    </details>
  );
}
