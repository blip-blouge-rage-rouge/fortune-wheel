import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { useStore, type Mode } from './store';
import { DICTS } from './i18n';
import { WheelCanvas, type WheelHandle } from './components/WheelCanvas';
import { SectorEditor } from './components/SectorEditor';
import { HistoryList } from './components/HistoryList';
import { planSpin } from './lib/spin';
import { randomFloat, randomInt } from './lib/rng';
import { clampWinners, FAST_SPIN_MS, seriesStyles, type Sector } from './lib/wheel';
import { getPalette, PALETTES, sectorColors } from './lib/palettes';
import { musicStart, musicStop, playFanfare, setAudioLevels, unlockAudio } from './audio';
import { Modal } from './components/Modal';
import { UpdateToast } from './components/UpdateToast';
import { applyTelegramColors, initTelegram } from './telegram';
import { decodeShare, shareCodeFromHash, type SharePayload } from './lib/io';
import { drawResultImage, shareOrDownload, toPng, type ImageKind } from './lib/resultImage';

interface Result { labels: string[]; ids: string[]; mode: Mode; spinId: string; at: number }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function App() {
  const { sectors, settings, lastRemoved, setSettings, removeWinners, undoRemove, pushHistory, replaceSectors } = useStore();
  const t = DICTS[settings.lang];
  const wheel = useRef<WheelHandle>(null);
  const liveLabel = useRef<HTMLDivElement>(null);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [seriesInfo, setSeriesInfo] = useState('');
  const [announce, setAnnounce] = useState('');
  const [error, setError] = useState('');
  // Під час серії колесо показує робочу копію секторів.
  const [working, setWorking] = useState<Sector[] | null>(null);
  const [notice, setNotice] = useState('');
  const cancelled = useRef(false);

  const yesNo = useMemo<Sector[]>(() => [{ id: 'yes', label: t.yes, color: '#00c48c' }, { id: 'no', label: t.no, color: '#ff3864' }], [t]);
  const shown: Sector[] = working ?? (settings.mode === 'yesno' ? yesNo : sectors);
  const palette = getPalette(settings.paletteId);
  const colors = useMemo(() => sectorColors(shown.length, palette, shown.map((s) => s.color)), [shown, palette]);
  const labels = useMemo(() => shown.map((s) => s.label), [shown]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.lang;
    const bg = settings.theme === 'dark' ? '#0b0614' : '#f6f3fc';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    applyTelegramColors(bg);
  }, [settings.theme, settings.lang]);

  // Telegram Mini App (ФВ-44): готовність, розгортання на весь екран, кольори шапки.
  useEffect(() => { void initTelegram(useStore.getState().settings.theme === 'dark' ? '#0b0614' : '#f6f3fc'); }, []);

  // Гучність і режим музики (ФВ-16).
  useEffect(() => {
    setAudioLevels({ sfx: settings.sfxVolume, music: settings.musicVolume, muted: !settings.sound });
  }, [settings.sfxVolume, settings.musicVolume, settings.sound]);
  useEffect(() => {
    if (!settings.sound || settings.musicMode === 'off') { musicStop(400); return; }
    if (settings.musicMode === 'spin') { if (!spinning) musicStop(400); return; }
    // «Завжди»: браузери дозволяють звук лише після жесту користувача.
    const start = () => { unlockAudio(); void musicStart(); };
    start();
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    return () => { window.removeEventListener('pointerdown', start); window.removeEventListener('keydown', start); };
  }, [settings.musicMode, settings.sound]); // eslint-disable-line react-hooks/exhaustive-deps

  const celebrate = useCallback(() => {
    playFanfare();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) {
      const colors = settings.theme === 'dark' ? ['#ff2bd6', '#22d3ee', '#c084fc', '#facc15'] : undefined;
      void confetti({ particleCount: 140, spread: 80, origin: { y: 0.35 }, colors, disableForReducedMotion: true });
    }
  }, [settings.sound, settings.theme]);

  /** Закриває вікно результату й застосовує автовидалення (ФВ-10). */
  const closeResult = useCallback(() => {
    if (!result) return;
    if (result.mode !== 'yesno' && settings.removeAfterWin) removeWinners(result.ids);
    wheel.current?.highlight(null);
    setResult(null);
  }, [result, settings.removeAfterWin, removeWinners]);

  /** Екстрена зупинка: результат не зараховується, нічого не видаляється й не пишеться в історію. */
  const emergencyStop = useCallback(() => {
    cancelled.current = true;
    wheel.current?.stop();
  }, []);

  const onCancelled = useCallback(() => {
    setWorking(null);
    setNotice(t.stopped);
    setAnnounce(t.stopped);
  }, [t]);

  const spin = useCallback(async () => {
    if (spinning) return;
    unlockAudio();
    if (result) closeResult();
    const base = settings.mode === 'yesno' ? yesNo : useStore.getState().sectors;
    if (base.length < 2) { setError(t.needTwo); return; }
    setError('');
    setNotice('');
    cancelled.current = false;
    setSpinning(true);
    if (settings.sound && settings.musicMode !== 'off') void musicStart();
    const fullMs = settings.durationSec * 1000;

    try {
      if (settings.mode !== 'multi') {
        const target = randomInt(base.length);
        const plan = planSpin({ startRotation: wheel.current!.rotation(), sectorCount: base.length, targetIndex: target, durationMs: fullMs, style: 'intrigue', rand: randomFloat });
        if ((await wheel.current!.spin(plan)) === 'cancelled') return onCancelled();
        const win = base[target]!;
        wheel.current!.highlight(target);
        celebrate();
        setAnnounce(t.resultAnnounce(win.label));
        const spinId = pushHistory({ mode: settings.mode, results: [win.label] });
        setResult({ labels: [win.label], ids: [win.id], mode: settings.mode, spinId, at: Date.now() });
        return;
      }

      // Серія «кілька переможців» (ФВ-20, ФВ-50): проміжні швидкі, фінал з інтригою.
      const count = clampWinners(settings.winners, base.length);
      const styles = seriesStyles(count);
      let pool = base.slice();
      const won: Sector[] = [];
      for (let i = 0; i < count; i++) {
        setWorking(pool);
        setSeriesInfo(t.series(i + 1, count));
        await sleep(60); // дати колесу перемалюватися з новим набором
        if (cancelled.current) return onCancelled();
        const target = randomInt(pool.length);
        const style = styles[i]!;
        const plan = planSpin({ startRotation: wheel.current!.rotation(), sectorCount: pool.length, targetIndex: target, durationMs: style === 'fast' ? Math.min(FAST_SPIN_MS, fullMs) : fullMs, style, rand: randomFloat });
        if ((await wheel.current!.spin(plan)) === 'cancelled') return onCancelled();
        const win = pool[target]!;
        won.push(win);
        wheel.current!.highlight(target);
        if (liveLabel.current) liveLabel.current.textContent = win.label;
        if (i < count - 1) {
          await sleep(900);
          if (cancelled.current) return onCancelled();
          pool = pool.filter((s) => s.id !== win.id);
        }
      }
      celebrate();
      setAnnounce(t.resultAnnounce(won.map((w) => w.label).join(', ')));
      const spinId = pushHistory({ mode: 'multi', results: won.map((w) => w.label) });
      setResult({ labels: won.map((w) => w.label), ids: won.map((w) => w.id), mode: 'multi', spinId, at: Date.now() });
    } finally {
      setSpinning(false);
      setSeriesInfo('');
      if (useStore.getState().settings.musicMode !== 'always') musicStop(1500);
    }
  }, [spinning, result, closeResult, settings, yesNo, t, celebrate, pushHistory, onCancelled]);

  // Колесо з посилання (ФВ-32): #w=… у адресі.
  const [pendingShare, setPendingShare] = useState<SharePayload | null>(null);
  useEffect(() => {
    const check = () => {
      const code = shareCodeFromHash(location.hash);
      if (!code) return;
      const p = decodeShare(code);
      history.replaceState(null, '', location.pathname + location.search);
      if (p) setPendingShare(p);
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);

  /** Картинка з результатом (ФВ-34). */
  const [imgBusy, setImgBusy] = useState(false);
  const saveImage = useCallback(async (kind: ImageKind) => {
    const cv = wheel.current?.canvas();
    if (!cv || !result) return;
    setImgBusy(true);
    try {
      const date = new Intl.DateTimeFormat(settings.lang === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(result.at);
      const img = drawResultImage({
        wheel: cv, theme: settings.theme, kind, appName: t.appName,
        kicker: result.labels.length > 1 ? t.winners : t.winner, winners: result.labels,
        footer: `${date} · ${t.spinId}: ${result.spinId} · ${t.localCheck}`,
      });
      await shareOrDownload(await toPng(img), `koleso-${result.spinId}-${kind}.png`, t.appName);
    } finally { setImgBusy(false); }
  }, [result, settings.lang, settings.theme, t]);

  // Після закриття результату серії повертаємо колесо до основного списку.
  useEffect(() => { if (!result && !spinning) setWorking(null); }, [result, spinning]);

  // Клавіатура (ФВ-11, 4.1.8): Пробіл/Enter — крутити, Esc — закрити результат.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      const typing = ['input', 'textarea', 'select', 'button', 'summary'].includes(tag) || !!document.querySelector('.modal');
      if (e.key === 'Escape' && spinning) { e.preventDefault(); emergencyStop(); return; }
      if (e.key === 'Escape' && result) { e.preventDefault(); closeResult(); return; }
      if ((e.key === ' ' || e.key === 'Enter') && !typing) { e.preventDefault(); void spin(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spin, closeResult, result, spinning, emergencyStop]);

  const undoLabel = lastRemoved.length === 1 ? t.undo(lastRemoved[0]!.sector.label) : t.undoMany(lastRemoved.length);

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="logo"><span className="logo-dot" aria-hidden="true" />{t.appName}</h1>
        <div className="topbar-actions">
          <button className="chip" onClick={() => setSettings({ sound: !settings.sound })} aria-pressed={settings.sound} aria-label={t.sound}>
            {settings.sound ? '🔊' : '🔇'}
          </button>
          <button className="chip" onClick={() => setSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })} aria-label={t.theme}>
            {settings.theme === 'dark' ? '☾' : '☀'}
          </button>
          <button className="chip" onClick={() => setSettings({ lang: settings.lang === 'uk' ? 'en' : 'uk' })} aria-label="Мова / Language">
            {settings.lang === 'uk' ? 'UA' : 'EN'}
          </button>
        </div>
      </header>

      <main className="layout">
        <section className="stage" aria-label={t.appName}>
          <WheelCanvas ref={wheel} labels={labels} colors={colors} theme={settings.theme} liveLabel={liveLabel} ariaLabel={`${t.appName}: ${labels.length}`} />
          <div className="live-label" ref={liveLabel} aria-hidden="true" />
          <div className="series-info" aria-hidden="true">{seriesInfo}</div>
          {spinning
            ? <button className="spin-btn stop" onClick={emergencyStop}>■ {t.stop}</button>
            : <button className="spin-btn" onClick={() => void spin()}>{t.spin}</button>}
          <p className="hint">{spinning ? t.hintStop : t.hintKeys}</p>
          {notice && !spinning && <p className="notice" role="status">{notice}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          {lastRemoved.length > 0 && !spinning && !result && (
            <button className="link-btn" onClick={undoRemove}>↺ {undoLabel}</button>
          )}
        </section>

        <aside className="panel">
          <details className="card" open>
            <summary>{t.settings}</summary>
            <div className="field">
              <span className="field-label">{t.mode}</span>
              <div className="segmented" role="radiogroup" aria-label={t.mode}>
                {(['classic', 'yesno', 'multi'] as const).map((m) => (
                  <button key={m} role="radio" aria-checked={settings.mode === m} className={settings.mode === m ? 'on' : ''} disabled={spinning}
                    onClick={() => setSettings({ mode: m })}>
                    {m === 'classic' ? t.modeClassic : m === 'yesno' ? t.modeYesNo : t.modeMulti}
                  </button>
                ))}
              </div>
            </div>
            {settings.mode === 'multi' && (
              <label className="field row">
                <span className="field-label">{t.winnersCount}</span>
                <input type="number" min={1} max={100} value={settings.winners} disabled={spinning}
                  onChange={(e) => setSettings({ winners: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} />
              </label>
            )}
            {settings.mode !== 'yesno' && (
              <label className="field row switch">
                <span className="field-label">{t.removeAfterWin}</span>
                <input type="checkbox" checked={settings.removeAfterWin} onChange={(e) => setSettings({ removeAfterWin: e.target.checked })} />
              </label>
            )}
            <label className="field">
              <span className="field-label">{t.duration}: {settings.durationSec} {t.seconds}</span>
              <input type="range" min={3} max={20} step={1} value={settings.durationSec} disabled={spinning}
                onChange={(e) => setSettings({ durationSec: Number(e.target.value) })} />
            </label>
            <div className="field">
              <span className="field-label">{t.music}</span>
              <div className="segmented" role="radiogroup" aria-label={t.music}>
                {(['off', 'spin', 'always'] as const).map((m) => (
                  <button key={m} role="radio" aria-checked={settings.musicMode === m} className={settings.musicMode === m ? 'on' : ''}
                    onClick={() => { unlockAudio(); setSettings({ musicMode: m }); }}>
                    {m === 'off' ? t.musicOff : m === 'spin' ? t.musicSpin : t.musicAlways}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span className="field-label">{t.musicVolume}: {Math.round(settings.musicVolume * 100)}%</span>
              <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} disabled={settings.musicMode === 'off'}
                onChange={(e) => setSettings({ musicVolume: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span className="field-label">{t.sfxVolume}: {Math.round(settings.sfxVolume * 100)}%</span>
              <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume}
                onChange={(e) => setSettings({ sfxVolume: Number(e.target.value) })} />
            </label>
            <div className="field">
              <span className="field-label">{t.palette}</span>
              <div className="palettes">
                {PALETTES.map((p) => (
                  <button key={p.id} className={`palette ${settings.paletteId === p.id ? 'on' : ''}`} onClick={() => setSettings({ paletteId: p.id })}
                    aria-pressed={settings.paletteId === p.id} aria-label={p.name[settings.lang]} title={p.name[settings.lang]}>
                    {p.colors.slice(0, 5).map((c) => <span key={c} style={{ background: c }} />)}
                  </button>
                ))}
              </div>
            </div>
          </details>

          <SectorEditor disabled={spinning || settings.mode === 'yesno'} />
          <HistoryList />
        </aside>
      </main>

      <div className="sr-only" aria-live="assertive">{announce}</div>
      <UpdateToast busy={spinning} />

      {result && (
        <div className="result-backdrop" onClick={closeResult}>
          <div className="result" role="dialog" aria-modal="true" aria-labelledby="result-title" onClick={(e) => e.stopPropagation()}>
            <p className="result-kicker" id="result-title">{result.labels.length > 1 ? t.winners : t.winner}</p>
            {result.labels.length === 1
              ? <p className="result-main">{result.labels[0]}</p>
              : <ol className="result-list">{result.labels.map((l, i) => <li key={i}>{l}</li>)}</ol>}
            <p className="result-note">{t.spinId}: {result.spinId} · {t.localCheck}</p>
            <div className="img-btns">
              <button className="btn ghost" disabled={imgBusy} onClick={() => void saveImage('post')}>▣ {t.imagePost}</button>
              <button className="btn ghost" disabled={imgBusy} onClick={() => void saveImage('story')}>▯ {t.imageStory}</button>
            </div>
            <button className="spin-btn small" autoFocus onClick={closeResult}>{t.close}</button>
          </div>
        </div>
      )}
      {pendingShare && (
        <Modal title={t.openSharedTitle} onClose={() => setPendingShare(null)}>
          <p>{t.openSharedText(pendingShare.sectors.length)}</p>
          <ol className="preview">
            {pendingShare.sectors.slice(0, 6).map((s, i) => <li key={i}>{s.label}</li>)}
            {pendingShare.sectors.length > 6 && <li className="muted">…</li>}
          </ol>
          <div className="row-between">
            <button className="btn ghost" onClick={() => setPendingShare(null)}>{t.cancel}</button>
            <button className="btn" onClick={() => {
              replaceSectors(pendingShare.sectors);
              setSettings({ mode: 'classic', ...(pendingShare.paletteId ? { paletteId: pendingShare.paletteId } : {}) });
              setPendingShare(null);
            }}>{t.open}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
