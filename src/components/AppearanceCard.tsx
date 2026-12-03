import { useRef, useState } from 'react';
import { useStore, type PointerShape, type SoundKind } from '../store';
import { useAssets, MAX_IMAGE_BYTES } from '../assets';
import { DICTS } from '../i18n';
import { FONTS } from '../lib/fonts';
import { PALETTES } from '../lib/palettes';
import { deleteBlob, putBlob } from '../lib/blobStore';
import { setCustomSound, unlockAudio } from '../audio';

const POINTERS: { id: PointerShape; path: string }[] = [
  { id: 'triangle', path: 'M8 6 H32 L20 30 Z' },
  { id: 'arrow', path: 'M17 3 H23 V17 H30 L20 33 L10 17 H17 Z' },
  { id: 'pin', path: 'M20 33 L11.5 18 A10 10 0 1 1 28.5 18 Z' },
  { id: 'needle', path: 'M14 9 A6 6 0 0 1 26 9 L21.5 9 L20 36 L18.5 9 Z' },
  { id: 'gem', path: 'M20 3 L30 14 L20 33 L10 14 Z' },
];

const MAX_SOUND_BYTES = 10 * 1024 * 1024;

/**
 * Смужки палітри одним фоном кнопки (без вкладених елементів):
 * Safari на iPhone (і Telegram на iOS) не розтягує вкладені span у кнопці.
 */
function paletteStripes(colors: string[]): string {
  const c = colors.slice(0, 5);
  const step = 100 / c.length;
  return `linear-gradient(90deg, ${c.map((col, i) => `${col} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`).join(', ')})`;
}

/** Оформлення: палітра, шрифт, стрілка, лого, фон, власні звуки (ФВ-25–29, 51). */
export function AppearanceCard({ disabled }: { disabled: boolean }) {
  const { settings, setSettings } = useStore();
  const { logo, bgUrl, setLogo, clearLogo, setBackground, clearBackground } = useAssets();
  const t = DICTS[settings.lang];
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);
  const bgInput = useRef<HTMLInputElement>(null);
  const soundInput = useRef<HTMLInputElement>(null);
  const soundKind = useRef<SoundKind>('music');

  const guard = async (fn: () => Promise<void>) => {
    setError(''); setBusy(true);
    try { await fn(); } catch { setError(t.fileError.read); } finally { setBusy(false); }
  };

  const onImage = (file: File, kind: 'logo' | 'bg') => guard(async () => {
    if (!file.type.startsWith('image/')) return setError(t.notImage);
    if (file.size > MAX_IMAGE_BYTES) return setError(t.tooBig(15));
    if (kind === 'logo') { await setLogo(file); setSettings({ hasLogo: true }); }
    else { await setBackground(file); setSettings({ background: { ...settings.background, kind: 'image' } }); }
  });

  const onSound = (file: File, kind: SoundKind) => guard(async () => {
    if (file.size > MAX_SOUND_BYTES) return setError(t.tooBig(10));
    unlockAudio();
    const data = await file.arrayBuffer();
    if (!(await setCustomSound(kind, data.slice(0)))) return setError(t.notAudio);
    await putBlob(`sound:${kind}`, new Blob([data], { type: file.type || 'audio/mpeg' }));
    setSettings({ customSounds: { ...settings.customSounds, [kind]: file.name } });
  });

  const resetSound = (kind: SoundKind) => guard(async () => {
    await deleteBlob(`sound:${kind}`);
    await setCustomSound(kind, null);
    const next = { ...settings.customSounds };
    delete next[kind];
    setSettings({ customSounds: next });
  });

  const soundName = { music: t.soundMusic, click: t.soundClick, fanfare: t.soundFanfare } as const;

  return (
    <details className="card">
      <summary>{t.appearance}</summary>

      <div className="field">
        <span className="field-label">{t.palette}</span>
        <div className="palettes">
          {PALETTES.map((p) => (
            <button key={p.id} className={`palette ${settings.paletteId === p.id ? 'on' : ''}`} onClick={() => setSettings({ paletteId: p.id })}
              aria-pressed={settings.paletteId === p.id} aria-label={p.name[settings.lang]} title={p.name[settings.lang]}
              style={{ background: paletteStripes(p.colors) }} />
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">{t.font}</span>
        <div className="font-grid">
          {FONTS.map((f) => (
            <button key={f.id} className={`font-tile ${settings.fontId === f.id ? 'on' : ''}`} aria-pressed={settings.fontId === f.id}
              onClick={() => setSettings({ fontId: f.id })} style={{ fontFamily: f.family, fontWeight: f.weight, fontSize: `${f.id === 'press-start' ? 9 : Math.round(15 * f.scale)}px` }}>
              <span>Їжак Ґава</span>
              <small>{f.id === 'system' ? t.fontSystem : f.name}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">{t.pointer}</span>
        <div className="pointer-grid" role="radiogroup" aria-label={t.pointer}>
          {POINTERS.map((p) => (
            <button key={p.id} role="radio" aria-checked={settings.pointer === p.id} aria-label={t.pointerNames[p.id]} title={t.pointerNames[p.id]}
              className={`pointer-tile ${settings.pointer === p.id ? 'on' : ''}`} onClick={() => setSettings({ pointer: p.id })}>
              <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d={p.path} /></svg>
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">{t.logo}</span>
        <div className="asset-row">
          {logo ? <img src={logo.src} alt="" className="asset-thumb round" /> : <span className="asset-thumb empty" aria-hidden="true">—</span>}
          <button className="btn ghost" disabled={busy} onClick={() => logoInput.current?.click()}>{logo ? t.replace : t.upload}</button>
          {logo && <button className="btn ghost danger" disabled={busy} onClick={() => void guard(async () => { await clearLogo(); setSettings({ hasLogo: false }); })}>{t.remove}</button>}
        </div>
        <p className="muted small">{t.logoHint}</p>
        <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onImage(f, 'logo'); }} />
      </div>

      <div className="field">
        <span className="field-label">{t.background}</span>
        <div className="segmented" role="radiogroup" aria-label={t.background}>
          {(['none', 'color', 'image'] as const).map((k) => (
            <button key={k} role="radio" aria-checked={settings.background.kind === k} className={settings.background.kind === k ? 'on' : ''}
              onClick={() => {
                if (k === 'image' && !bgUrl) { bgInput.current?.click(); return; }
                setSettings({ background: { ...settings.background, kind: k } });
              }}>
              {k === 'none' ? t.bgNone : k === 'color' ? t.bgColor : t.bgImage}
            </button>
          ))}
        </div>
        {settings.background.kind === 'color' && (
          <label className="asset-row">
            <input type="color" value={settings.background.color} onChange={(e) => setSettings({ background: { kind: 'color', color: e.target.value } })} aria-label={t.bgColor} />
            <span className="muted">{settings.background.color}</span>
          </label>
        )}
        {settings.background.kind === 'image' && bgUrl && (
          <div className="asset-row">
            <img src={bgUrl} alt="" className="asset-thumb" />
            <button className="btn ghost" disabled={busy} onClick={() => bgInput.current?.click()}>{t.replace}</button>
            <button className="btn ghost danger" disabled={busy} onClick={() => void guard(async () => { await clearBackground(); setSettings({ background: { ...settings.background, kind: 'none' } }); })}>{t.remove}</button>
          </div>
        )}
        <input ref={bgInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onImage(f, 'bg'); }} />
      </div>

      <div className="field">
        <span className="field-label">{t.customSounds}</span>
        {(['music', 'click', 'fanfare'] as const).map((k) => (
          <div key={k} className="sound-row">
            <div className="sound-info">
              <strong>{soundName[k]}</strong>
              <span className="muted small">{settings.customSounds[k] ?? t.soundDefault}</span>
            </div>
            <button className="btn ghost" disabled={busy || disabled} onClick={() => { soundKind.current = k; soundInput.current?.click(); }}>{t.upload}</button>
            {settings.customSounds[k] && <button className="icon-btn danger" disabled={busy || disabled} aria-label={`${t.reset}: ${soundName[k]}`} title={t.reset} onClick={() => void resetSound(k)}>↺</button>}
          </div>
        ))}
        <p className="muted small">{t.soundHint}</p>
        <input ref={soundInput} type="file" accept="audio/*,.mp3,.ogg,.wav,.m4a" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onSound(f, soundKind.current); }} />
      </div>

      {error && <p className="error" role="alert">{error}</p>}
    </details>
  );
}
