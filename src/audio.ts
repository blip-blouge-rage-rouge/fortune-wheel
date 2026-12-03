/**
 * Звуки (ФВ-16). Клацання й фанфари синтезуються Web Audio API.
 * Фонова музика — файл public/audio/music.mp3 (власний згенерований трек, CC0;
 * замовник може замінити його своїм із тією самою назвою). Відтворюється через
 * AudioBufferSourceNode з loop, тож цикл безшовний.
 *
 * Схема: [ефекти] → sfxGain ┐
 *        [музика] → musicGain ┴→ master → вихід
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let lastClick = 0;

let musicBuffer: AudioBuffer | null = null;
let musicLoading: Promise<AudioBuffer | null> | null = null;
let musicSource: AudioBufferSourceNode | null = null;
let volumes = { sfx: 0.8, music: 0.5, muted: false };
/** Чи хочемо, щоб музика грала. Потрібно, бо файл вантажиться асинхронно: стоп під час завантаження не має «запізнілого» старту. */
let musicDesired = false;
/** Позиція в треку, з якої продовжити (с), і момент старту поточного відтворення. */
let musicOffset = 0;
let musicStartedAt = 0;

const MUSIC_URL = `${import.meta.env.BASE_URL}audio/music.mp3`;

/** Власні звуки замовника (ФВ-51): декодовані буфери, якщо задані. */
const custom: { music?: AudioBuffer; click?: AudioBuffer; fanfare?: AudioBuffer } = {};

/**
 * Встановлює власний звук (або повертає стандартний, якщо data = null).
 * Повертає false, якщо файл не вдалося декодувати.
 */
export async function setCustomSound(kind: 'music' | 'click' | 'fanfare', data: ArrayBuffer | null): Promise<boolean> {
  const c = ensure();
  if (!c) return false;
  if (!data) {
    delete custom[kind];
  } else {
    try { custom[kind] = await c.decodeAudioData(data); } catch { return false; }
  }
  if (kind === 'music') {
    // Новий трек — з початку; якщо музика грала, перезапускаємо з новим.
    musicBuffer = null; musicLoading = null; musicOffset = 0;
    if (musicSource) { musicStop(300); setTimeout(() => void musicStart(), 320); }
  }
  return true;
}

function playBuffer(buf: AudioBuffer, gain = 1) {
  const c = ensure();
  if (!c || !sfxGain) return;
  const src = c.createBufferSource();
  const g = c.createGain();
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(g).connect(sfxGain);
  src.start();
}

function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain.connect(master);
    musicGain.connect(master);
    master.connect(ctx.destination);
    applyVolumes();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function applyVolumes() {
  if (!ctx || !master || !sfxGain || !musicGain) return;
  const now = ctx.currentTime;
  master.gain.setTargetAtTime(volumes.muted ? 0 : 1, now, 0.05);
  sfxGain.gain.setTargetAtTime(volumes.sfx * 0.75, now, 0.05);
  musicGain.gain.setTargetAtTime(volumes.music * 0.9, now, 0.05);
}

/** Викликати з обробника жесту користувача, щоб браузер дозволив звук. */
export function unlockAudio(): void {
  ensure();
}

export function setAudioLevels(v: { sfx: number; music: number; muted: boolean }): void {
  volumes = v;
  applyVolumes();
}

/** Коротке «клац» на межі сектору. */
export function playClick(): void {
  const c = ensure();
  if (!c || !sfxGain || volumes.muted) return;
  const now = c.currentTime;
  if (now - lastClick < 0.028) return; // не частіше ~35 разів на секунду
  lastClick = now;
  if (custom.click) return playBuffer(custom.click, 0.8);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(1800, now);
  osc.frequency.exponentialRampToValueAtTime(600, now + 0.03);
  g.gain.setValueAtTime(0.18, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
  osc.connect(g).connect(sfxGain);
  osc.start(now);
  osc.stop(now + 0.05);
}

/** Фанфари на результат: мажорне арпеджіо. */
export function playFanfare(): void {
  const c = ensure();
  if (!c || !sfxGain || volumes.muted) return;
  if (custom.fanfare) return playBuffer(custom.fanfare);
  const now = c.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((f, i) => {
    const t = now + i * 0.11;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (i === notes.length - 1 ? 0.9 : 0.25));
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    osc.connect(lp).connect(g).connect(sfxGain!);
    osc.start(t);
    osc.stop(t + 1);
  });
}

function loadMusic(c: AudioContext): Promise<AudioBuffer | null> {
  if (custom.music) return Promise.resolve(custom.music);
  if (musicBuffer) return Promise.resolve(musicBuffer);
  musicLoading ??= fetch(MUSIC_URL)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => c.decodeAudioData(b))
    .then((buf) => (musicBuffer = buf))
    .catch(() => { musicLoading = null; return null; });
  return musicLoading;
}

/** Запускає фонову музику (якщо вже грає — нічого не робить). */
export async function musicStart(): Promise<void> {
  musicDesired = true;
  const c = ensure();
  if (!c || !musicGain || musicSource) return;
  const buf = await loadMusic(c);
  if (!buf || musicSource || !musicDesired) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  // Колесо стартує з плавного наростання.
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.4);
  src.connect(g).connect(musicGain);
  // Продовжуємо з місця, де музика зупинилася минулого разу, а не з початку.
  const offset = musicOffset % buf.duration;
  src.start(c.currentTime, offset);
  musicStartedAt = c.currentTime - offset;
  musicSource = src;
  src.onended = () => { if (musicSource === src) musicSource = null; };
  (src as AudioBufferSourceNode & { _fade?: GainNode })._fade = g;
}

/** Плавно зупиняє музику. */
export function musicStop(fadeMs = 1200): void {
  musicDesired = false;
  const c = ctx;
  const src = musicSource as (AudioBufferSourceNode & { _fade?: GainNode }) | null;
  if (!c || !src) return;
  musicSource = null;
  // Запам'ятовуємо позицію (з урахуванням згасання), щоб наступного разу продовжити.
  const dur = src.buffer?.duration ?? 0;
  if (dur > 0) musicOffset = (c.currentTime + fadeMs / 1000 - musicStartedAt) % dur;
  const g = src._fade;
  if (g) {
    g.gain.cancelScheduledValues(c.currentTime);
    g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + fadeMs / 1000);
  }
  src.stop(c.currentTime + fadeMs / 1000 + 0.05);
}

export const isMusicPlaying = () => musicSource !== null;

/** Чи має грати фонова музика за режимом і станом обертання (ФВ-16). Звук вимикається окремо — приглушенням. */
export function musicWanted(mode: 'off' | 'spin' | 'always', spinning: boolean): boolean {
  return mode === 'always' || (mode === 'spin' && spinning);
}
