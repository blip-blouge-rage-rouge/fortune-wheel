"""
Генератор фонової музики для «Колеса фортуни» (ФВ-16).

Трек повністю синтезується цим скриптом (без семплів), тому вільний від чужих прав.
Ліцензія результату: CC0 1.0 — можна використовувати як завгодно.

Запуск:  python3 scripts/generate-music.py   (потрібні numpy і ffmpeg)
Результат: public/audio/music.mp3 — безшовний цикл 8 тактів.
"""
import subprocess
import numpy as np

SR = 44100
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 8
LEN = int(BARS * BAR * SR)
rng = np.random.default_rng(6122026)


def note(n):
    """MIDI-номер → частота."""
    return 440.0 * 2 ** ((n - 69) / 12)


def env(n, a=0.005, d=0.1, s=0.6, r=0.1, hold=None):
    """ADSR-обвідна довжиною n семплів."""
    t = np.arange(n) / SR
    hold = hold if hold is not None else max(0.0, n / SR - r)
    e = np.where(t < a, t / a, 1.0)
    e = np.where((t >= a) & (t < a + d), 1 - (1 - s) * (t - a) / d, e)
    e = np.where((t >= a + d) & (t < hold), s, e)
    e = np.where(t >= hold, s * np.clip(1 - (t - hold) / r, 0, 1), e)
    return e


def lowpass(x, cutoff):
    """Простий однополюсний ФНЧ."""
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def saw(f, n, detune=0.0):
    t = np.arange(n) / SR
    ph = (f * (1 + detune) * t) % 1.0
    return 2 * ph - 1


def add(buf, sig, start):
    start = int(start)
    end = min(len(buf), start + len(sig))
    if start < len(buf):
        buf[start:end] += sig[: end - start]


L = np.zeros(LEN + SR * 2)
R = np.zeros(LEN + SR * 2)

# Акорди (ля мінор): Am – F – C – G, по 2 такти
chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
roots = [45, 41, 36, 43]

# Барабани
for bar in range(BARS):
    b0 = bar * BAR
    # бочка: 1, «і» перед 3, 3 (з невеликою синкопою)
    for pos in [0, 1.75, 2.0, 3.5 if bar % 2 else 2.75]:
        n = int(0.45 * SR)
        t = np.arange(n) / SR
        f = 48 + 90 * np.exp(-t * 30)
        k = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) * 0.9
        add(L, k, (b0 + pos * BEAT) * SR); add(R, k, (b0 + pos * BEAT) * SR)
    # клеп на 2 і 4
    for pos in [1, 3]:
        n = int(0.25 * SR)
        noise = rng.uniform(-1, 1, n)
        t = np.arange(n) / SR
        c = noise * (np.exp(-t * 18) + 0.6 * np.exp(-((t - 0.012) ** 2) * 4e5)) * 0.35
        c = c - lowpass(c, 900)
        add(L, c * 0.95, (b0 + pos * BEAT) * SR); add(R, c, (b0 + pos * BEAT) * SR)
    # хай-хети: восьмі, на 4-му такті — шістнадцяті «рол»
    steps = 16 if bar % 4 == 3 else 8
    for s in range(steps):
        n = int(0.06 * SR)
        noise = rng.uniform(-1, 1, n)
        h = (noise - lowpass(noise, 7000)) * np.exp(-np.arange(n) / SR * 60) * (0.16 if s % 2 == 0 else 0.1)
        pan = 0.35 if s % 2 else -0.35
        add(L, h * (1 - pan), (b0 + s * BAR / steps) * SR); add(R, h * (1 + pan), (b0 + s * BAR / steps) * SR)

# Бас (808-подібний синус з легким перевантаженням)
for i, root in enumerate(roots):
    for half in range(2):
        start = (i * 2 + half) * BAR
        n = int(BAR * SR)
        t = np.arange(n) / SR
        b = np.tanh(1.8 * np.sin(2 * np.pi * note(root - 12 + 12) / 2 * t)) * env(n, 0.01, 0.4, 0.55, 0.15) * 0.42
        add(L, b, start * SR); add(R, b, start * SR)

# Арпеджіо шістнадцятими з затримкою (неоновий «пульс»)
arp = np.zeros_like(L)
for bar in range(BARS):
    ch = chords[bar // 2]
    pattern = [0, 1, 2, 1, 2, 0, 2, 1] * 2
    for s, idx in enumerate(pattern):
        n = int(BEAT / 4 * SR * 0.9)
        octave = 12 if (s // 4) % 2 else 0
        f = note(ch[idx] + 12 + octave)
        x = (saw(f, n) + saw(f, n, 0.006)) * 0.5
        x = lowpass(x, 1800 + 1400 * (bar % 2)) * env(n, 0.003, 0.06, 0.3, 0.04) * 0.16
        add(arp, x, (bar * BAR + s * BEAT / 4) * SR)
delay = int(BEAT * 0.75 * SR)
arp_d = np.zeros_like(arp)
arp_d[delay:] = arp[:-delay] * 0.35
L += arp + arp_d * 0.6
R += arp * 0.8 + arp_d

# Пед: розстроєні пилки, тихо, широко
for i, ch in enumerate(chords):
    n = int(2 * BAR * SR)
    pad_l = np.zeros(n); pad_r = np.zeros(n)
    for m in ch:
        pad_l += saw(note(m), n, -0.004); pad_r += saw(note(m), n, 0.004)
    e = env(n, 0.6, 0.5, 0.8, 0.6)
    add(L, lowpass(pad_l, 1100) * e * 0.05, i * 2 * BAR * SR)
    add(R, lowpass(pad_r, 1100) * e * 0.05, i * 2 * BAR * SR)

# Безшовний цикл: «хвіст» після 8 тактів додаємо на початок
L[: len(L) - LEN] += L[LEN:]
R[: len(R) - LEN] += R[LEN:]
L, R = L[:LEN], R[:LEN]

mix = np.stack([L, R], axis=1)
mix = np.tanh(mix * 1.1)
mix = mix / np.max(np.abs(mix)) * 0.7
pcm = (mix * 32767).astype(np.int16)

subprocess.run(
    ["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
     "-c:a", "libmp3lame", "-b:a", "128k",
     "-metadata", "title=Fortune Wheel Loop", "-metadata", "artist=fortune-wheel (generated)",
     "-metadata", "copyright=CC0 1.0", "public/audio/music.mp3"],
    input=pcm.tobytes(), check=True,
)
print(f"public/audio/music.mp3: {LEN / SR:.1f} c, цикл {BARS} тактів, {BPM} BPM")
