"""Christmas in Stone, v3 score: original, synthesised here (no third-party licence needed). 120 bpm, 4/4, 10 s.

Every cut in build-v3.py falls on a beat (one beat = 0.5 s). The hook is sound design that matches the captions:
  0.0  "Not glass."    a glass ting
  1.0  "Not ceramic."  a duller ceramic clink
  2.0  the engraving   a dense stone knock, then a riser
  3.0  the reveal      a second knock and the groove drops in: kick, snap, shaker, bass, felt piano, bells
  8.0  the end card    the groove stops; the last chord and the bells ring out, near-silent by 10 s for the loop

Usage (from the reel folder): python3 scripts/audio-v3.py  ->  build/v3/mix.wav (-14 LUFS, peaks under -1 dBFS)
"""
import os
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR, DUR = 48000, 10.0
N = int(SR * DUR)
t = np.arange(N) / SR
BEAT = 0.5
rng = np.random.default_rng(11)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def lp(x, f, o=2):
    return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi, o=2):
    return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)


def place(sig, start, gain=1.0):
    out = np.zeros(N)
    i0 = int(round(start * SR))
    n = min(len(sig), N - i0)
    out[i0:i0 + n] = sig[:n] * gain
    return out


def modal(f0, ratios, decays, amps, length, click=0.0, click_lp=6000):
    """A struck object: damped sine modes plus a short filtered click for the strike."""
    tt = np.arange(int(length * SR)) / SR
    out = sum(a * np.exp(-tt / d) * np.sin(2 * np.pi * f0 * r * tt + rng.uniform(0, 6.3))
              for r, d, a in zip(ratios, decays, amps))
    if click:
        out += lp(rng.standard_normal(len(tt)) * np.exp(-tt / 0.003), click_lp) * click
    return out * np.clip(tt / 0.0015, 0, 1)


# ---------------------------------------------------------------- hook foley
glass = modal(2350, [1, 2.76, 5.40, 8.93], [0.9, 0.45, 0.22, 0.10], [1, 0.5, 0.28, 0.12], 1.4, click=0.15, click_lp=9000)
ceramic = modal(1480, [1, 2.15, 3.62, 5.1], [0.16, 0.09, 0.05, 0.03], [1, 0.6, 0.35, 0.2], 0.5, click=0.35, click_lp=5000)
stone = modal(310, [1, 1.93, 3.1, 4.6, 6.2], [0.11, 0.06, 0.04, 0.025, 0.018], [1, 0.8, 0.55, 0.35, 0.2], 0.45,
              click=0.9, click_lp=3500)
stone = lp(stone, 4200)
foley = place(glass, 0.0, 0.55) + place(ceramic, 1.0, 0.7) + place(stone, 2.0, 0.95) + place(stone, 3.0, 0.8)

# a filtered-noise riser across the engraving close-up, cut dead on the reveal
riser = bp(rng.standard_normal(N), 900, 7000) * np.interp(t, [2.0, 2.96, 3.0], [0, 1, 0]) ** 2.2 * 0.09
sweep = np.zeros(N)
seg = (t >= 2.0) & (t < 3.0)
sweep[seg] = np.sin(2 * np.pi * np.cumsum(np.interp(t[seg], [2.0, 3.0], [180, 1400])) / SR) * \
    np.interp(t[seg], [2.0, 2.96, 3.0], [0, 1, 0]) ** 3 * 0.03


# ---------------------------------------------------------------- drums (from the reveal at 3.0 to the end card at 8.0)
def kick():
    tt = np.arange(int(0.45 * SR)) / SR
    f = 46 + 70 * np.exp(-tt / 0.035)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.22)
    return lp(body + lp(rng.standard_normal(len(tt)), 2500) * np.exp(-tt / 0.004) * 0.25, 4000)


def snap():
    tt = np.arange(int(0.25 * SR)) / SR
    env = sum(np.exp(-np.clip(tt - d, 0, None) / 0.008) * (tt >= d) for d in (0, 0.009, 0.018)) + np.exp(-tt / 0.07) * 0.6
    return bp(rng.standard_normal(len(tt)), 1100, 5200) * env * 0.5


def shaker(v):
    tt = np.arange(int(0.09 * SR)) / SR
    return hp(rng.standard_normal(len(tt)), 6500) * np.clip(tt / 0.012, 0, 1) * np.exp(-tt / 0.03) * v


drums = np.zeros(N)
beats = np.arange(3.0, 8.0, BEAT)
for b in beats:
    k = round((b - 3.0) / BEAT)
    if k % 2 == 0:
        drums += place(kick(), b, 0.9)
    else:
        drums += place(snap(), b, 0.55)
# shaker: 8ths through the hook (quietly) and the groove, with a little swing
for b in np.arange(0.0, 8.0, BEAT / 2):
    k = round(b / (BEAT / 2))
    off = 0.018 if k % 2 else 0.0
    drums += place(shaker(0.32 if k % 2 else 0.5), b + off, 0.35 if b < 3.0 else 1.0)


# ---------------------------------------------------------------- harmony
def piano_note(m, start, vel, end):
    """Felt piano: inharmonic partials, three slightly detuned strings, two-stage decay, soft hammer."""
    f0 = hz(m)
    i0, i1 = int(start * SR), min(N, int((end + 0.3) * SR))
    tt = np.arange(i1 - i0) / SR
    out = np.zeros_like(tt)
    bright = 0.55 + 0.45 * vel
    for k in range(1, 12):
        fk = f0 * k * np.sqrt(1 + 0.00035 * k * k)
        if fk > 9000:
            break
        env = 0.72 * np.exp(-tt / (0.45 / (1 + 0.3 * k))) + 0.28 * np.exp(-tt / (2.6 / (1 + 0.15 * k)))
        for c in (-0.7, 0.0, 0.7):
            out += bright ** (k - 1) / k ** 1.05 / 3 * env * np.sin(2 * np.pi * fk * 2 ** (c / 1200) * tt + rng.uniform(0, 6.3))
    out *= np.clip(tt / 0.004, 0, 1) * np.clip(1 - (tt - (end - start)) / 0.3, 0, 1)
    full = np.zeros(N)
    full[i0:i1] = vel * lp(out, 2400 + 2500 * vel)
    return full


def bell(m, start, vel, length=1.6):
    tt = np.arange(int(length * SR)) / SR
    f0 = hz(m)
    out = sum(a * np.exp(-tt / d) * np.sin(2 * np.pi * f0 * r * tt) for r, d, a in
              [(1, 1.1, 1), (2.0, 0.6, 0.35), (3.01, 0.35, 0.18), (4.2, 0.18, 0.12)])
    return place(out * np.clip(tt / 0.002, 0, 1), start, vel)


# (start, end, chord midi notes, bass midi)
CHORDS = [
    (0.0, 2.0, [62, 66, 69, 76], 38),        # Dmaj9 (add 9 on top), just a held pad under the hook
    (2.0, 3.0, [59, 62, 66, 69], 47),        # Bm7: tension over the engraving
    (3.0, 4.0, [62, 66, 69, 73, 76], 38),    # Dmaj9: the reveal
    (4.0, 5.0, [59, 62, 66, 69, 73], 35),    # Bm9
    (5.0, 6.0, [55, 59, 62, 66, 69], 43),    # Gmaj9: the mantel
    (6.0, 7.0, [52, 55, 59, 62, 66], 40),    # Em9
    (7.0, 8.0, [57, 62, 64, 67, 71], 45),    # A7sus4 -> resolves on the end card
    (8.0, 10.0, [50, 57, 62, 66, 69, 76], 38),  # Dmaj9, rings out
]
piano = np.zeros(N)
bass = np.zeros(N)
for s, e, notes, root in CHORDS:
    hook = s < 3.0
    for j, m in enumerate(notes):
        piano += piano_note(m, s + j * 0.012, 0.22 if hook else 0.34, e)
    if s >= 3.0 and s < 8.0:                                  # re-strike on the off-beats in the groove
        for b in np.arange(s + BEAT / 2, e, BEAT):
            for j, m in enumerate(notes[1:]):
                piano += piano_note(m, b + j * 0.008, 0.16, b + BEAT / 2)
    if s >= 3.0:                                              # bass: warm plucked sine on each beat
        for b in np.arange(s, min(e, 8.0) if s < 8.0 else s + 0.01, BEAT):
            tt = np.arange(int(0.45 * SR)) / SR
            f = hz(root)
            note = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt / 0.28)
            bass += place(np.tanh(1.5 * note) * np.clip(tt / 0.006, 0, 1), b, 0.55)
    if s == 8.0:
        tt = np.arange(int(2.0 * SR)) / SR
        bass += place(np.sin(2 * np.pi * hz(root) * tt) * np.exp(-tt / 0.9), s, 0.5)
bass = lp(bass, 420)

# bell melody: answers each caption, then sparkles over the end card
MELODY = [(0.0, 81, 0.18), (1.0, 78, 0.16), (3.0, 81, 0.30), (3.5, 83, 0.22), (3.75, 85, 0.22), (4.0, 86, 0.30),
          (5.0, 83, 0.26), (5.5, 81, 0.22), (6.0, 79, 0.26), (6.5, 78, 0.22), (7.0, 76, 0.26), (7.5, 79, 0.22),
          (8.0, 78, 0.34), (8.25, 81, 0.2), (8.5, 86, 0.22), (8.75, 90, 0.16)]
bells = sum(bell(m, s, v) for s, m, v in MELODY)


# ---------------------------------------------------------------- mix
def room(x, rt60=1.7, predelay=0.02):
    L = int((rt60 + 0.2) * SR)
    tt = np.arange(L) / SR
    out = np.zeros((N, 2))
    for c in range(2):
        ir = lp(rng.standard_normal(L), 5500) * np.exp(-tt * 6.9 / rt60)
        ir[:int(predelay * SR)] = 0
        ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = fftconvolve(x, ir)[:N]
    return out


def pan(x, p):
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


# sidechain-style pump on the music from the kick, so the groove breathes
pump = np.ones(N)
for b in beats[::2]:
    seg = (t >= b) & (t < b + 0.3)
    pump[seg] = 1 - 0.35 * np.exp(-(t[seg] - b) / 0.09)

music = pan(piano * pump, -0.1) * 0.9 + pan(bells, 0.2) * 0.8 + pan(bass * pump, 0) * 1.0
fx = pan(foley, 0) * 1.0 + pan(riser, 0) + np.stack([sweep, sweep], 1)
dr = pan(drums, 0) * 0.9
dry = music + fx + dr
wet = 0.35 * room(piano + bells) + 0.25 * room(foley) + 0.08 * room(drums)
mix = dry + wet
mix *= np.clip((DUR - t) / 1.4, 0, 1)[:, None] ** 1.2          # rings out to near-silence so the loop restarts cleanly
mix *= np.clip(t / 0.002, 0, 1)[:, None]

meter = pyln.Meter(SR)
mix *= 10 ** ((-14.0 - meter.integrated_loudness(mix)) / 20)
th = 10 ** (-4 / 20)                                           # soft-clip only the very top
a = np.abs(mix)
mix = np.where(a > th, np.sign(mix) * (th + (1 - th) * np.tanh((a - th) / (1 - th))), mix)
mix *= min(1.0, 10 ** (-1.2 / 20) / np.abs(mix).max())
os.makedirs(os.path.join(ROOT, 'build/v3'), exist_ok=True)
sf.write(os.path.join(ROOT, 'build/v3/mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print('LUFS %.1f  peak %.1f dBFS' % (meter.integrated_loudness(mix), 20 * np.log10(np.abs(mix).max())))
