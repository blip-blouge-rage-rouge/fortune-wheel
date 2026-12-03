/**
 * Звуки (ФВ-16). Клацання й фанфари синтезуються Web Audio API — без сторонніх файлів,
 * тож ліцензійних питань немає. Фонова музика (CC0) та заміна звуків власними — окремий крок
 * (теки public/audio/, ФВ-51).
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let lastClick = 0;

function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Викликати з обробника жесту користувача, щоб браузер дозволив звук. */
export function unlockAudio(): void {
  ensure();
}

/** Коротке «клац» на межі сектору. Частота залежить від швидкості через частоту викликів. */
export function playClick(): void {
  const c = ensure();
  if (!c || !master) return;
  const now = c.currentTime;
  if (now - lastClick < 0.028) return; // не частіше ~35 разів на секунду
  lastClick = now;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(1800, now);
  osc.frequency.exponentialRampToValueAtTime(600, now + 0.03);
  g.gain.setValueAtTime(0.18, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
  osc.connect(g).connect(master);
  osc.start(now);
  osc.stop(now + 0.05);
}

/** Фанфари на результат: мажорне арпеджіо. */
export function playFanfare(): void {
  const c = ensure();
  if (!c || !master) return;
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
    osc.connect(lp).connect(g).connect(master!);
    osc.start(t);
    osc.stop(t + 1);
  });
}
