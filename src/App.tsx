import { createRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { allWheels, isFirstRun, MAX_WHEELS, useStore, type Mode } from './store';
import { DICTS } from './i18n';
import { WheelCanvas, type WheelHandle } from './components/WheelCanvas';
import { SectorEditor } from './components/SectorEditor';
import { HistoryList } from './components/HistoryList';
import { planSpin } from './lib/spin';
import { randomFloat, randomInt } from './lib/rng';
import { FAST_SPIN_MS, planSeries, rankElimination, seriesStyles, turboTiming, type MultiOrder, type Sector } from './lib/wheel';
import { assignInstant, clampTeams, MAX_TEAMS, teamOfPick } from './lib/teams';
import { getPalette, sectorColors } from './lib/palettes';
import { musicStart, musicStop, musicWanted, playFanfare, setAudioLevels, setCustomSound, unlockAudio } from './audio';
import { Modal } from './components/Modal';
import { UpdateToast } from './components/UpdateToast';
import { GuideDialog } from './components/GuideDialog';
import { AppearanceCard } from './components/AppearanceCard';
import { useAssets } from './assets';
import { getBlob } from './lib/blobStore';
import { getFont } from './lib/fonts';
import { applyTelegramColors, initTelegram, isIOS, isTelegramLaunch, onTelegramLanguage, openExternal, startTelegramAccelerometer } from './telegram';
import { SHAKE_THRESHOLD, ShakeDetector } from './lib/shake';
import { decodeShare, shareCodeFromHash, type SharePayload } from './lib/io';
import { drawResultImage, toPng, type ImageKind } from './lib/resultImage';
import { saveBlob } from './lib/save';
import { resultUrl, type ResultSnapshot } from './lib/resultLink';

interface Result { labels: string[]; ids: string[]; mode: Mode; variant?: MultiOrder; spinId: string; at: number; /** Склади команд (ФВ-22). */ teams?: string[][]; /** Результати коліс (ФВ-23). */ pairs?: { name: string; value: string }[] }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function App() {
  const { sectors, settings, lastRemoved, setSettings, removeWinners, undoRemove, pushHistory, replaceSectors } = useStore();
  const extraWheels = useStore((s) => s.extraWheels);
  const mainName = useStore((s) => s.mainName);
  const addWheel = useStore((s) => s.addWheel);
  const multiWheel = settings.mode === 'multiwheel';
  const wheelsList = useMemo(() => allWheels({ sectors, extraWheels, mainName }), [sectors, extraWheels, mainName]);
  /** Посилання на колеса й підписи під ними в режимі «Кілька коліс» (ФВ-23). */
  const multiRefs = useMemo(() => Array.from({ length: MAX_WHEELS }, () => createRef<WheelHandle>()), []);
  const multiLive = useMemo(() => Array.from({ length: MAX_WHEELS }, () => createRef<HTMLDivElement>()), []);
  const t = DICTS[settings.lang];
  const { logo, bgUrl } = useAssets();
  const font = getFont(settings.fontId);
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
  const [tgReady, setTgReady] = useState(false);
  /** Довідка при запуску (поки не вимкнено) і за кнопкою «?». */
  const [guideOpen, setGuideOpen] = useState(() => useStore.getState().settings.showGuide);
  const cancelled = useRef(false);
  type Turbo = { spinMs: number; pauseMs: number } | null;
  const turbo = useRef<Turbo>(null);
  const fastLeftRef = useRef(0);
  const [canTurbo, setCanTurbo] = useState(false);
  /** Чи вже крутили колесо в цій сесії (для безпечного автооновлення). */
  const touchedRef = useRef(false);

  const yesNo = useMemo<Sector[]>(() => [{ id: 'yes', label: t.yes, color: '#00c48c' }, { id: 'no', label: t.no, color: '#ff3864' }], [t]);
  const shown: Sector[] = working ?? (settings.mode === 'yesno' ? yesNo : sectors);
  const palette = getPalette(settings.paletteId);
  const colors = useMemo(() => sectorColors(shown.length, palette, shown.map((s) => s.color)), [shown, palette]);
  const labels = useMemo(() => shown.map((s) => s.label), [shown]);
  /** Кольори команд — з поточної палітри, але яскравіші для заголовків. */
  const teamColors = useMemo(() => (settings.theme === 'dark' ? ['#f472b6', '#22d3ee', '#a3e635', '#facc15', '#c084fc', '#fb923c', '#60a5fa', '#34d399', '#f87171', '#e879f9'] : ['#be185d', '#0e7490', '#4d7c0f', '#a16207', '#7c3aed', '#c2410c', '#1d4ed8', '#047857', '#b91c1c', '#a21caf']), [settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.lang;
    const bg = settings.theme === 'dark' ? '#0b0614' : '#f6f3fc';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    applyTelegramColors(bg);
  }, [settings.theme, settings.lang]);

  // У режимі «Кілька коліс» має бути щонайменше 2 колеса.
  useEffect(() => {
    if (multiWheel && useStore.getState().extraWheels.length === 0) addWheel(Array.from({ length: 4 }, (_, k) => `${t.wheelName(2)} · ${k + 1}`));
  }, [multiWheel]); // eslint-disable-line react-hooks/exhaustive-deps

  // Оформлення (ФВ-26, 27, 51): лого, фон і власні звуки підвантажуються з пристрою.
  useEffect(() => {
    void useAssets.getState().load();
    const cs = useStore.getState().settings.customSounds;
    (['music', 'click', 'fanfare'] as const).forEach((k) => {
      if (cs[k]) void getBlob(`sound:${k}`).then(async (b) => { if (b) await setCustomSound(k, await b.arrayBuffer()); });
    });
  }, []);

  // Фон сторінки й шрифт результату.
  useEffect(() => {
    const st = document.body.style;
    const bg = settings.background;
    const base = settings.theme === 'dark' ? '11,6,20' : '246,243,252';
    if (bg.kind === 'image' && bgUrl) {
      st.background = `linear-gradient(rgba(${base},0.62), rgba(${base},0.62)), url("${bgUrl}") center / cover fixed no-repeat`;
    } else if (bg.kind === 'color') {
      st.background = bg.color;
    } else {
      st.background = '';
    }
    // Обраний шрифт — для всього сайту, а не лише колеса. font-size-adjust вирівнює висоту літер,
    // щоб широкі шрифти (Press Start 2P) не розпирали кнопки, а дрібні (Caveat) не ставали нечитабельними.
    const root = document.documentElement.style;
    root.setProperty('--wheel-font', font.family);
    root.setProperty('--wheel-weight', String(font.weight));
    root.setProperty('--ui-font', font.family);
    root.setProperty('--ui-adjust', font.id === 'system' ? 'none' : '0.52');
  }, [settings.background, settings.theme, bgUrl, font]);

  // Telegram Mini App (ФВ-44): готовність, розгортання на весь екран, кольори шапки.
  useEffect(() => {
    onTelegramLanguage((code) => {
      const st = useStore.getState().settings;
      // Мова з Telegram — лише при найпершому відкритті; потім діє вибір користувача в застосунку.
      if (!isFirstRun || st.langChosen) return;
      const lang = code.startsWith('en') ? 'en' : 'uk';
      if (lang !== st.lang) useStore.getState().setSettings({ lang });
    });
    void initTelegram(useStore.getState().settings.theme === 'dark' ? '#0b0614' : '#f6f3fc').then((tg) => setTgReady(!!tg));
  }, []);

  // Гучність і режим музики (ФВ-16).
  useEffect(() => {
    setAudioLevels({ sfx: settings.sfxVolume, music: settings.musicVolume, muted: !settings.sound });
  }, [settings.sfxVolume, settings.musicVolume, settings.sound]);
  // Чи має зараз грати музика, вирішує лише режим і стан обертання.
  // Кнопка звуку музику не зупиняє, а приглушує (setAudioLevels), тож після ввімкнення вона просто знову чутна.
  useEffect(() => {
    if (!musicWanted(settings.musicMode, spinning)) { musicStop(spinning ? 400 : 1500); return; }
    // Браузери дозволяють звук лише після жесту користувача.
    const start = () => { unlockAudio(); void musicStart(); };
    start();
    if (settings.musicMode !== 'always') return;
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    return () => { window.removeEventListener('pointerdown', start); window.removeEventListener('keydown', start); };
  }, [settings.musicMode, spinning]);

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
    if (result.mode !== 'yesno' && settings.removeAfterWin && result.ids.length) removeWinners(result.ids);
    wheel.current?.highlight(null);
    multiRefs.forEach((r) => r.current?.highlight(null));
    setResult(null);
  }, [result, settings.removeAfterWin, removeWinners]);

  /** Екстрена зупинка: результат не зараховується, нічого не видаляється й не пишеться в історію. */
  const emergencyStop = useCallback(() => {
    cancelled.current = true;
    wheel.current?.stop();
    multiRefs.forEach((r) => r.current?.stop());
  }, [multiRefs]);

  const onCancelled = useCallback(() => {
    setWorking(null);
    setNotice(t.stopped);
    setAnnounce(t.stopped);
  }, [t]);

  const spin = useCallback(async (only?: number) => {
    if (spinning) return;
    unlockAudio();
    if (result) closeResult();
    const base = settings.mode === 'yesno' ? yesNo : useStore.getState().sectors;
    const mw = settings.mode === 'multiwheel'
      ? allWheels(useStore.getState()).map((w, i) => ({ ...w, i })).filter((w) => only === undefined || w.i === only)
      : [];
    if (settings.mode === 'multiwheel' ? mw.some((w) => w.sectors.length < 2) : base.length < 2) {
      setError(settings.mode === 'multiwheel' ? t.needTwoEach : t.needTwo); return;
    }
    setError('');
    setNotice('');
    cancelled.current = false;
    turbo.current = null;
    touchedRef.current = true;
    setSpinning(true);
    const fullMs = settings.durationSec * 1000;

    try {
      // Кілька коліс одночасно (ФВ-23): кожне зі своїм результатом, обраним заздалегідь.
      if (settings.mode === 'multiwheel') {
        const targets = mw.map((w) => randomInt(w.sectors.length));
        const outcomes = await Promise.all(mw.map((w, k) => {
          const h = multiRefs[w.i]!.current!;
          return h.spin(planSpin({ startRotation: h.rotation(), sectorCount: w.sectors.length, targetIndex: targets[k]!, durationMs: fullMs, style: 'intrigue', rand: randomFloat }));
        }));
        if (outcomes.includes('cancelled')) return onCancelled();
        mw.forEach((w, k) => multiRefs[w.i]!.current!.highlight(targets[k]!));
        const pairs = mw.map((w, k) => ({ name: w.name || t.wheelName(w.i + 1), value: w.sectors[targets[k]!]!.label, id: w.sectors[targets[k]!]!.id }));
        const lines = pairs.map((p) => `${p.name}: ${p.value}`);
        celebrate();
        setAnnounce(t.resultAnnounce(lines.join('; ')));
        const spinId = pushHistory({ mode: 'multiwheel', results: lines });
        setResult({ labels: lines, ids: pairs.map((p) => p.id), mode: 'multiwheel', pairs: pairs.map(({ name, value }) => ({ name, value })), spinId, at: Date.now() });
        return;
      }

      // Поділ на команди (ФВ-22).
      if (settings.mode === 'teams') {
        const k = clampTeams(settings.teamsCount, base.length);
        let teams: Sector[][];
        if (settings.teamsHow === 'instant') {
          teams = assignInstant(base, k);
        } else {
          teams = Array.from({ length: k }, () => []);
          let pool = base.slice();
          const animated = base.length - 1; // останній учасник дістається без обертання
          const styles = seriesStyles(animated);
          for (let i = 0; i < animated; i++) {
            setWorking(pool);
            setSeriesInfo(t.teamsProgress(i + 1, base.length));
            await sleep(turbo.current ? 16 : 60);
            if (cancelled.current) return onCancelled();
            const target = randomInt(pool.length);
            const style = styles[i]!;
            const fastLeft = styles.slice(i).filter((x) => x === 'fast').length;
            fastLeftRef.current = fastLeft;
            setCanTurbo(!turbo.current && fastLeft > 2);
            const tt = style === 'fast' ? (turbo.current as Turbo) : null;
            const plan = planSpin({ startRotation: wheel.current!.rotation(), sectorCount: pool.length, targetIndex: target, durationMs: tt ? tt.spinMs : style === 'fast' ? Math.min(FAST_SPIN_MS, fullMs) : fullMs, style, rand: randomFloat });
            if ((await wheel.current!.spin(plan)) === 'cancelled') return onCancelled();
            const s = pool[target]!;
            const team = teamOfPick(i, k);
            teams[team]!.push(s);
            wheel.current!.highlight(target);
            if (liveLabel.current) liveLabel.current.textContent = `${t.teamName(team + 1)}: ${s.label}`;
            await sleep(tt ? tt.pauseMs : i === animated - 1 ? 500 : 700);
            if (cancelled.current) return onCancelled();
            pool = pool.filter((x) => x.id !== s.id);
          }
          teams[teamOfPick(animated, k)]!.push(pool[0]!);
        }
        const names = teams.map((m) => m.map((x) => x.label));
        const lines = names.map((m, i) => `${t.teamName(i + 1)}: ${m.join(', ')}`);
        celebrate();
        setAnnounce(t.resultAnnounce(lines.join('; ')));
        const spinId = pushHistory({ mode: 'teams', results: lines });
        setResult({ labels: lines, ids: [], mode: 'teams', teams: names, spinId, at: Date.now() });
        return;
      }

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

      // Серія «Кілька переможців» (ФВ-20, ФВ-50, ред. 1.3).
      //  first — «Перший обраний — переміг»; last — «До останнього» (вибування по одному).
      const order = settings.multiOrder;
      const sp = planSeries(order, base.length, settings.winners);
      let pool = base.slice();
      const picked: Sector[] = [];
      for (let i = 0; i < sp.animated; i++) {
        setWorking(pool);
        setSeriesInfo(order === 'last' ? t.eliminating(i + 1, sp.animated, pool.length) : t.series(i + 1, sp.animated));
        await sleep(turbo.current ? 16 : 60); // дати колесу перемалюватися з новим набором
        if (cancelled.current) return onCancelled();
        const target = randomInt(pool.length);
        const style = sp.styles[i]!;
        const fastLeft = sp.styles.slice(i).filter((x) => x === 'fast').length;
        fastLeftRef.current = fastLeft;
        setCanTurbo(!turbo.current && fastLeft > 2);
        // Темп фіксується в момент натискання «Прискорити», щоб усі решта проміжних обертань тривали однаково.
        const tt = style === 'fast' ? (turbo.current as Turbo) : null;
        const plan = planSpin({ startRotation: wheel.current!.rotation(), sectorCount: pool.length, targetIndex: target, durationMs: tt ? tt.spinMs : style === 'fast' ? Math.min(FAST_SPIN_MS, fullMs) : fullMs, style, rand: randomFloat });
        if ((await wheel.current!.spin(plan)) === 'cancelled') return onCancelled();
        const s = pool[target]!;
        picked.push(s);
        wheel.current!.highlight(target);
        if (liveLabel.current) liveLabel.current.textContent = order === 'last' ? t.out(s.label) : `${i + 1}. ${s.label}`;
        await sleep(i === sp.animated - 1 ? 500 : tt ? tt.pauseMs : 900);
        if (cancelled.current) return onCancelled();
        if (i < sp.animated - 1 || order === 'last') pool = pool.filter((x) => x.id !== s.id);
      }
      let places: Sector[];
      if (order === 'last') {
        const champion = pool[0]!;
        places = rankElimination(picked, champion);
        setWorking([champion]); // на колесі лишається переможець
        await sleep(60);
        wheel.current!.highlight(0);
        if (liveLabel.current) liveLabel.current.textContent = champion.label;
      } else {
        // Останній сектор, що лишився, отримує останнє місце без обертання.
        places = sp.autoLast ? [...picked, base.find((x) => !picked.some((p) => p.id === x.id))!] : picked;
      }
      celebrate();
      setAnnounce(t.resultAnnounce(places.map((w, k) => `${k + 1}. ${w.label}`).join(', ')));
      const spinId = pushHistory({ mode: 'multi', variant: order, results: places.map((w) => w.label) });
      setResult({
        labels: places.map((w) => w.label),
        // «Видаляти сектор, що випав» стосується призових місць серії «перший обраний»; у «до останнього» вибувають усі.
        ids: order === 'first' ? places.map((w) => w.id) : [],
        mode: 'multi', variant: order, spinId, at: Date.now(),
      });
    } finally {
      setSpinning(false);
      setCanTurbo(false);
      setSeriesInfo('');
    }
  }, [spinning, result, closeResult, settings, yesNo, t, celebrate, pushHistory, onCancelled, multiRefs]);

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
  /** У Telegram на телефоні картинка показується тут, а не відкривається поверх застосунку. */
  const [imgPreview, setImgPreview] = useState<{ url: string; link: string } | null>(null);
  const closePreview = useCallback(() => setImgPreview((p) => { if (p) URL.revokeObjectURL(p.url); return null; }), []);
  const saveImage = useCallback(async (kind: ImageKind) => {
    const cv = wheel.current?.canvas() ?? multiRefs[0]?.current?.canvas();
    if (!cv || !result) return;
    setImgBusy(true);
    try {
      const date = new Intl.DateTimeFormat(settings.lang === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(result.at);
      const text = {
        kind, theme: settings.theme, appName: t.appName,
        kicker: result.pairs ? t.resultsTitle : result.teams ? t.teamsTitle : result.labels.length > 1 ? (result.variant === 'last' ? t.standings : t.winners) : t.winner, winners: result.labels,
        firstPlace: t.place(1),
        teams: result.teams?.map((m, i) => ({ name: t.teamName(i + 1), color: teamColors[i % teamColors.length]!, members: m })),
        pairs: result.pairs,
        background: settings.background.kind === 'color' ? settings.background.color : undefined,
        footer: `${date} · ${t.spinId}: ${result.spinId} · ${t.localCheck}`,
      };
      const img = await drawResultImage({
        ...text, wheel: cv, font,
        wheels: result.pairs ? multiRefs.slice(0, wheelsList.length).map((r) => r.current?.canvas()).filter((c): c is HTMLCanvasElement => !!c) : undefined,
        backgroundImage: settings.background.kind === 'image' && bgUrl ? bgUrl : undefined,
      });
      const png = await toPng(img);
      const outcome = await saveBlob(png, `koleso-${result.spinId}-${kind}.png`, t.appName);
      if (outcome === 'preview') {
        const handles = result.pairs ? multiRefs.slice(0, wheelsList.length).map((r) => r.current) : [wheel.current ?? multiRefs[0]?.current ?? null];
        const wheels = handles.filter((h): h is WheelHandle => !!h).map((h) => h.snapshot());
        const snap: ResultSnapshot = {
          ...text, lang: settings.lang, fontId: settings.fontId, pointer: settings.pointer, wheels,
          teams: text.teams, pairs: text.pairs, background: text.background,
        };
        setImgPreview({ url: URL.createObjectURL(png), link: resultUrl(location.href.split('#')[0]!, snap) });
      }
    } finally { setImgBusy(false); }
  }, [result, settings.lang, settings.theme, settings.background, bgUrl, font, t, teamColors, multiRefs, wheelsList.length]);

  // Після закриття результату серії повертаємо колесо до основного списку.
  useEffect(() => { if (!result && !spinning) setWorking(null); }, [result, spinning]);

  // Струшування телефона (ФВ-12): акселерометр Telegram або датчик руху браузера.
  const spinRef = useRef(spin);
  spinRef.current = spin;
  useEffect(() => {
    if (!settings.shakeEnabled) return;
    const det = new ShakeDetector(SHAKE_THRESHOLD[settings.shakeSensitivity]);
    const onShake = () => {
      const st = useStore.getState();
      if (!st.settings.shakeEnabled || document.querySelector('.modal, .result')) return;
      void spinRef.current();
    };
    const feed = (x: number, y: number, z: number) => { if (det.feed(x, y, z, performance.now())) onShake(); };
    const stopTg = tgReady ? startTelegramAccelerometer(feed) : null;
    if (stopTg) return stopTg;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (a) feed(a.x ?? NaN, a.y ?? NaN, a.z ?? NaN);
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [settings.shakeEnabled, settings.shakeSensitivity, tgReady]);

  /** Увімкнення струшування: на iPhone потрібен дозвіл, і запитати його можна лише за натисканням. */
  const toggleShake = useCallback(async (on: boolean) => {
    setError('');
    if (!on) { setSettings({ shakeEnabled: false }); return; }
    const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
    if (!DME && !isTelegramLaunch()) { setError(t.shakeUnsupported); return; }
    if (DME?.requestPermission && !(tgReady && window.Telegram?.WebApp?.Accelerometer)) {
      try {
        if ((await DME.requestPermission()) !== 'granted') { setError(t.shakeDenied); return; }
      } catch { setError(t.shakeDenied); return; }
    }
    setSettings({ shakeEnabled: true });
  }, [setSettings, t, tgReady]);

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
        <h1 className="logo"><img className="logo-img" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={32} height={32} />{t.appName}</h1>
        <div className="topbar-actions">
          <button className="chip" onClick={() => setGuideOpen(true)} aria-label={t.help} title={t.help}>?</button>
          <button className="chip" onClick={() => setSettings({ sound: !settings.sound })} aria-pressed={settings.sound} aria-label={t.sound}>
            {settings.sound ? '🔊' : '🔇'}
          </button>
          <button className="chip" onClick={() => setSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })} aria-label={t.theme}>
            {settings.theme === 'dark' ? '☾' : '☀'}
          </button>
          <button className="chip" onClick={() => setSettings({ lang: settings.lang === 'uk' ? 'en' : 'uk', langChosen: true })} aria-label="Мова / Language">
            {settings.lang === 'uk' ? 'UA' : 'EN'}
          </button>
        </div>
      </header>

      <main className="layout">
        <section className="stage" aria-label={t.appName}>
          {multiWheel ? (
            <div className="wheel-grid">
              {wheelsList.map((w, i) => (
                <div className="mw" key={w.id}>
                  <div className="mw-name">{w.name || t.wheelName(i + 1)}</div>
                  <WheelCanvas ref={multiRefs[i]} labels={w.sectors.map((s) => s.label)} colors={sectorColors(w.sectors.length, palette, w.sectors.map((s) => s.color))}
                    theme={settings.theme} fontId={settings.fontId} pointer={settings.pointer} logo={logo} liveLabel={multiLive[i]!} ariaLabel={`${w.name || t.wheelName(i + 1)}: ${w.sectors.length}`} />
                  <div className="live-label mw-live" ref={multiLive[i]} aria-hidden="true" />
                  <button className="btn ghost mw-spin" onClick={() => void spin(i)} disabled={spinning}>{t.spinOne}</button>
                </div>
              ))}
            </div>
          ) : (
            <>
              <WheelCanvas ref={wheel} labels={labels} colors={colors} theme={settings.theme} fontId={settings.fontId} pointer={settings.pointer} logo={logo} liveLabel={liveLabel} ariaLabel={`${t.appName}: ${labels.length}`} />
              <div className="live-label" ref={liveLabel} aria-hidden="true" />
            </>
          )}
          <div className="series-info" aria-hidden="true">{seriesInfo}</div>
          {spinning
            ? <button className="spin-btn stop" onClick={emergencyStop}>■ {t.stop}</button>
            : <button className="spin-btn" onClick={() => void spin()}>{multiWheel ? t.spinAll : t.spin}</button>}
          {canTurbo && spinning && (
            <button className="link-btn" onClick={() => { turbo.current = turboTiming(fastLeftRef.current); setCanTurbo(false); }}>⏩ {t.turbo}</button>
          )}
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
                {(['classic', 'yesno', 'multi', 'teams', 'multiwheel'] as const).map((m) => (
                  <button key={m} role="radio" aria-checked={settings.mode === m} className={settings.mode === m ? 'on' : ''} disabled={spinning}
                    onClick={() => setSettings({ mode: m })}>
                    {m === 'classic' ? t.modeClassic : m === 'yesno' ? t.modeYesNo : m === 'multi' ? t.modeMulti : m === 'teams' ? t.modeTeams : t.modeMultiWheel}
                  </button>
                ))}
              </div>
            </div>
            {multiWheel && <p className="muted small">{t.multiWheelHint}</p>}
            {settings.mode === 'teams' && (
              <>
                <label className="field row">
                  <span className="field-label">{t.teamsCount}</span>
                  <input type="number" min={2} max={MAX_TEAMS} value={settings.teamsCount} disabled={spinning}
                    onChange={(e) => setSettings({ teamsCount: Math.max(2, Math.min(MAX_TEAMS, Number(e.target.value) || 2)) })} />
                </label>
                <div className="field">
                  <span className="field-label">{t.teamsHow}</span>
                  <div className="segmented two" role="radiogroup" aria-label={t.teamsHow}>
                    {(['spin', 'instant'] as const).map((h) => (
                      <button key={h} role="radio" aria-checked={settings.teamsHow === h} className={settings.teamsHow === h ? 'on' : ''} disabled={spinning}
                        onClick={() => setSettings({ teamsHow: h })}>{h === 'spin' ? t.teamsSpin : t.teamsInstant}</button>
                    ))}
                  </div>
                  <p className="muted small">{settings.teamsHow === 'spin' ? t.teamsHintSpin(Math.max(0, sectors.length - 1)) : t.teamsHintInstant}</p>
                </div>
              </>
            )}
            {settings.mode === 'multi' && (
              <div className="field">
                <span className="field-label">{t.multiOrder}</span>
                <div className="segmented two" role="radiogroup" aria-label={t.multiOrder}>
                  {(['first', 'last'] as const).map((o) => (
                    <button key={o} role="radio" aria-checked={settings.multiOrder === o} className={settings.multiOrder === o ? 'on' : ''} disabled={spinning}
                      onClick={() => setSettings({ multiOrder: o })}>
                      {o === 'first' ? t.orderFirst : t.orderLast}
                    </button>
                  ))}
                </div>
                <p className="muted small">{settings.multiOrder === 'first' ? t.orderFirstHint : t.orderLastHint(Math.max(0, sectors.length - 1))}</p>
              </div>
            )}
            {settings.mode === 'multi' && settings.multiOrder === 'first' && (
              <label className="field row">
                <span className="field-label">{t.winnersCount}</span>
                <input type="number" min={1} max={100} value={settings.winners} disabled={spinning}
                  onChange={(e) => setSettings({ winners: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} />
              </label>
            )}
            {settings.mode !== 'yesno' && settings.mode !== 'teams' && !(settings.mode === 'multi' && settings.multiOrder === 'last') && (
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
            <label className="field row switch">
              <span className="field-label">{t.shake}</span>
              <input type="checkbox" checked={settings.shakeEnabled} onChange={(e) => void toggleShake(e.target.checked)} />
            </label>
            {settings.shakeEnabled ? (
              <div className="field">
                <span className="field-label">{t.shakeSensitivity}</span>
                <div className="segmented" role="radiogroup" aria-label={t.shakeSensitivity}>
                  {(['low', 'medium', 'high'] as const).map((k) => (
                    <button key={k} role="radio" aria-checked={settings.shakeSensitivity === k} className={settings.shakeSensitivity === k ? 'on' : ''}
                      onClick={() => setSettings({ shakeSensitivity: k })}>{k === 'low' ? t.shakeLow : k === 'medium' ? t.shakeMedium : t.shakeHigh}</button>
                  ))}
                </div>
              </div>
            ) : <p className="muted small">{t.shakeHint}</p>}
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
          </details>

          <AppearanceCard disabled={spinning} />
          <SectorEditor disabled={spinning || settings.mode === 'yesno'} />
          <HistoryList />
        </aside>
      </main>

      <footer className="app-footer">
        {t.appName} v{__APP_VERSION__}{__APP_BUILD__ ? ` · ${__APP_BUILD__}` : ''}
      </footer>

      <div className="sr-only" aria-live="assertive">{announce}</div>
      {guideOpen && <GuideDialog onClose={() => setGuideOpen(false)} />}
      <UpdateToast busy={spinning} touched={touchedRef.current || spinning || !!result} />

      {result && (
        <div className="result-backdrop" onClick={closeResult}>
          <div className="result" role="dialog" aria-modal="true" aria-labelledby="result-title" onClick={(e) => e.stopPropagation()}>
            <p className="result-kicker" id="result-title">{result.pairs ? t.resultsTitle : result.teams ? t.teamsTitle : result.labels.length > 1 ? (result.variant === 'last' ? t.standings : t.winners) : t.winner}</p>
            {result.teams && (
              <div className="teams">
                {result.teams.map((m, i) => (
                  <section key={i} className="team" style={{ borderColor: teamColors[i % teamColors.length] }}>
                    <h3 style={{ color: teamColors[i % teamColors.length] }}>{t.teamName(i + 1)} <span className="muted small">· {m.length}</span></h3>
                    <ul>{m.map((x, j) => <li key={j}>{x}</li>)}</ul>
                  </section>
                ))}
              </div>
            )}
            {result.pairs && (
              <div className="pairs">
                {result.pairs.map((p, i) => (
                  <div key={i} className="pair"><span className="muted">{p.name}</span><strong className="pair-value">{p.value}</strong></div>
                ))}
              </div>
            )}
            {!result.teams && !result.pairs && result.labels.length > 1 && <p className="place-1">{t.place(1)}</p>}
            {!result.teams && !result.pairs && <p className="result-main">{result.labels[0]}</p>}
            {!result.teams && !result.pairs && result.labels.length > 1 && (
              <ol className="places" start={2} aria-label={t.standings}>
                {result.labels.slice(1).map((l, i) => (
                  <li key={i} className={i < 2 ? `top top-${i + 2}` : ''}>
                    <span className="place-num">{i + 2}</span>
                    <span className="place-name">{l}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="result-note">{t.spinId}: {result.spinId} · {t.localCheck}</p>
            <div className="img-btns">
              <button className="btn ghost" disabled={imgBusy} onClick={() => void saveImage('post')}>▣ {t.imagePost}</button>
              <button className="btn ghost" disabled={imgBusy} onClick={() => void saveImage('story')}>▯ {t.imageStory}</button>
            </div>
            <button className="spin-btn small" autoFocus onClick={closeResult}>{t.close}</button>
          </div>
        </div>
      )}
      {imgPreview && (
        <Modal title={t.imageSaveTitle} onClose={closePreview}>
          <p className="muted small">{t.imageSaveHint(isIOS())}</p>
          <img className="img-preview" src={imgPreview.url} alt={t.imageSaveTitle} />
          <div className="row-between">
            <button className="btn ghost" onClick={closePreview}>{t.close}</button>
            <button className="btn" onClick={() => openExternal(imgPreview.link)}>{isIOS() ? t.openInSafari : t.openInBrowser}</button>
          </div>
        </Modal>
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
