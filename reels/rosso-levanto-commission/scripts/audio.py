"""Rosso Levanto v2 score: an original composition, synthesised here, so it needs no third-party licence.
96 bpm (one beat = 0.625 s), 4/4, D major with a B minor opening, 20.625 s; the film cuts on its beats.

  0.00 - 5.00   the stone, the design   a heartbeat pulse from the first frame, filtered pad, piano in eighths
  5.00 - 10.00  the making              a shaker on the eighths, A7sus4 and a riser into the reveal
  10.00         the reveal              a beat of silence, then a deep hit and a rolled Dadd9; the pad opens
  13.75 - 17.50 the home                the pulse falls back to half time, warmer voicings
  17.50 - 20.63 the close               a resolving Dmaj9, a high answer and bells under the lock-up

Usage (from the reel folder): python3 scripts/audio.py  ->  build/score.wav (-14 LUFS, peaks under -1 dBFS)
"""
import os
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = 0.625
SR, DUR = 48000, 33 * B
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(23)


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


# (start, end, bass, voicing)
BM9, GMAJ9, EM9, A7SUS4 = [59, 62, 66, 69, 73], [55, 59, 62, 66, 69], [55, 59, 62, 66, 71], [55, 57, 62, 64, 69]
DADD9, DMAJ9 = [57, 62, 64, 66, 69], [50, 57, 61, 64, 66, 69]
CHORDS = [(s * B, e * B, bass, v) for s, e, bass, v in [
    (0, 4, 47, BM9),          # the stone
    (4, 6, 43, GMAJ9),        # the design
    (6, 8, 40, EM9),
    (8, 10, 47, BM9),         # the making
    (10, 12, 43, GMAJ9),
    (12, 14, 40, EM9),
    (14, 16, 45, A7SUS4),     # tension into the reveal
    (16, 18, 38, DADD9),      # the reveal
    (18, 20, 47, BM9),
    (20, 22, 43, GMAJ9),
    (22, 24, 38, DADD9),      # the home
    (24, 26, 43, GMAJ9),
    (26, 28, 45, A7SUS4),
    (28, 33, 38, DMAJ9),      # the close
]]


# ---------------------------------------------------------------- pad: detuned soft saw-ish stacks, slow attack
def pad_voice(m, s, e):
    i0, i1 = int(s * SR), min(N, int((e + 1.2) * SR))
    tt = np.arange(i1 - i0) / SR
    out = np.zeros_like(tt)
    for det in (-6, 0, 6):
        f = hz(m) * 2 ** (det / 1200)
        for k in range(1, 7):
            out += np.sin(2 * np.pi * f * k * tt + rng.uniform(0, 6.3)) / k ** 1.6
    env = np.clip(tt / 0.7, 0, 1) * np.clip(1 - (tt - (e - s)) / 1.2, 0, 1)
    full = np.zeros(N)
    full[i0:i1] = out * env
    return full


pad = sum(pad_voice(m, s, e) for s, e, _, v in CHORDS for m in v)
# the filter opens across the film: dark and close at the hook, full at the reveal
cut = np.interp(t, [0, 2.45, 2.5, 9.8, 10.0, 17.5, DUR], [800, 1300, 1900, 3000, 4000, 3700, 2300])
pad_out = np.zeros(N)
blk = 2400
for i in range(0, N, blk):                                     # block-wise time-varying low-pass
    pad_out[i:i + blk] = lp(pad[max(0, i - 4800):i + blk], cut[i])[-(min(blk, N - i)):]
pad = pad_out * np.interp(t, [0, 0.4, 9.8, 9.85, 10.0, 17.5, DUR - 1.0, DUR], [0.6, 0.9, 1.0, 0.25, 1.3, 1.1, 0.8, 0.0])


# ---------------------------------------------------------------- felt piano
def piano_note(m, start, vel, length=2.2):
    f0 = hz(m)
    tt = np.arange(int(length * SR)) / SR
    out = np.zeros_like(tt)
    bright = 0.5 + 0.4 * vel
    for k in range(1, 12):
        fk = f0 * k * np.sqrt(1 + 0.00035 * k * k)
        if fk > 9000:
            break
        env = 0.7 * np.exp(-tt / (0.5 / (1 + 0.3 * k))) + 0.3 * np.exp(-tt / (2.4 / (1 + 0.15 * k)))
        for c in (-0.8, 0.0, 0.8):
            out += bright ** (k - 1) / k ** 1.05 / 3 * env * np.sin(2 * np.pi * fk * 2 ** (c / 1200) * tt + rng.uniform(0, 6.3))
    out *= np.clip(tt / 0.005, 0, 1) * np.clip((length - tt) / 0.3, 0, 1)
    return place(lp(out, 2000 + 2200 * vel), start, vel)


piano = np.zeros(N)
pattern = [0, 2, 4, 3, 1, 3, 4, 2]
for s, e, _, v in CHORDS[:-1]:
    hi = [m + 12 for m in v]
    step = B / 2 if s < 22 * B else B                      # eighths until the home, quarters there
    for j, b in enumerate(np.arange(s, e - 1e-6, step)):
        vel = 0.2 + 0.08 * min(b / (16 * B), 1) if b < 22 * B else 0.24
        if 16 * B - 0.25 <= b < 16 * B:
            continue                                           # the beat of silence before the reveal
        if j == 0:
            vel += 0.06                                        # lean on the chord change, where the cuts are
        piano += piano_note(hi[pattern[j % len(pattern)]], b + rng.uniform(0, 0.008), vel, 2.6)
# the reveal and the close: rolled chords and a high answer
for j, m in enumerate([38, 50, 57, 62, 64, 66, 69, 74]):
    piano += piano_note(m, 16 * B + j * 0.04, 0.44, 2.4)
for j, m in enumerate([43, 55, 59, 62, 66, 71]):
    piano += piano_note(m, 22 * B + j * 0.045, 0.32, 2.2)
for j, m in enumerate([38, 50, 57, 61, 64, 69, 73, 76]):
    piano += piano_note(m, 28 * B + j * 0.045, 0.42, 3.0)
piano += piano_note(81, 30 * B, 0.24, 1.8) + piano_note(78, 31 * B, 0.2, 1.4)


# ---------------------------------------------------------------- low pulse (heartbeat), riser and the hit
def thump(v):
    tt = np.arange(int(0.6 * SR)) / SR
    f = 44 + 38 * np.exp(-tt / 0.04)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.26)
    return lp(body, 300) * np.clip(tt / 0.004, 0, 1) * v


pulse = np.zeros(N)
for b in np.arange(0, 16 * B - 0.3, B):                        # a heartbeat on every beat from the first frame, building
    pulse += place(thump(0.3 + 0.4 * b / (16 * B)), b)
for b in np.arange(17 * B, 22 * B - 0.01, B):                  # the reveal: steady
    pulse += place(thump(0.55), b)
for b in np.arange(23 * B, 28 * B - 0.01, 2 * B):              # the home: half time
    pulse += place(thump(0.35), b)


def tick(v):                                                   # a very soft shaker on the eighths of the making
    tt = np.arange(int(0.06 * SR)) / SR
    return hp(rng.standard_normal(len(tt)), 7000) * np.exp(-tt / 0.012) * v


ticks = np.zeros(N)
for j, b in enumerate(np.arange(8 * B, 16 * B - 0.3, B / 2)):
    ticks += place(tick(0.07 if j % 2 else 0.04), b)
pulse += ticks

air = bp(rng.standard_normal(N), 2500, 9000) * 0.012 * np.interp(t, [0, 9.8, 10.0, DUR], [1.0, 1.3, 0.6, 0])
riser = bp(rng.standard_normal(N), 700, 8000) * np.interp(t, [7.5, 16 * B - 0.26, 16 * B - 0.25], [0, 1, 0]) ** 2.4 * 0.14

tt = np.arange(int(2.6 * SR)) / SR
boom = np.sin(2 * np.pi * np.cumsum(38 + 30 * np.exp(-tt / 0.08)) / SR) * np.exp(-tt / 0.9) * np.clip(tt / 0.003, 0, 1)
hit = place(boom, 0, 0.45) + place(boom, 8 * B, 0.3) + place(boom, 16 * B, 1.0) + place(boom, 22 * B, 0.4) + place(boom, 28 * B, 0.5)


# soft scene bells on the scene changes
def bell(m, start, vel, length=2.0):
    tt = np.arange(int(length * SR)) / SR
    out = sum(a * np.exp(-tt / d) * np.sin(2 * np.pi * hz(m) * r * tt) for r, d, a in
              [(1, 1.2, 1), (2.0, 0.6, 0.3), (3.01, 0.35, 0.15), (4.2, 0.2, 0.1)])
    return place(out * np.clip(tt / 0.002, 0, 1), start, vel)


bells = bell(78, 4 * B, 0.08) + bell(83, 6 * B, 0.06) + bell(81, 8 * B, 0.07) + bell(85, 16 * B, 0.12) + \
    bell(83, 22 * B, 0.08) + bell(90, 28 * B, 0.1) + bell(86, 29 * B, 0.06)


# ---------------------------------------------------------------- mix
def room(x, rt60=2.4, predelay=0.025):
    L = int((rt60 + 0.2) * SR)
    tt = np.arange(L) / SR
    out = np.zeros((N, 2))
    for c in range(2):
        ir = lp(rng.standard_normal(L), 5000) * np.exp(-tt * 6.9 / rt60)
        ir[:int(predelay * SR)] = 0
        ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = fftconvolve(x, ir)[:N]
    return out


def pan(x, p):
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


dry = pan(pad, -0.15) * 0.16 + pan(piano, 0.12) * 0.55 + pan(pulse, 0) * 0.75 + pan(hit, 0) * 0.8 + \
    pan(bells, 0.25) * 0.5 + pan(riser, 0) + pan(air, 0.3)
wet = room(pad * 0.16 + piano * 0.55 + bells * 0.5 + riser * 0.6, 2.6)
mix = dry + wet * 0.45
mix = hp(mix.T, 28).T
fade = np.clip((DUR - t) / 0.9, 0, 1)[:, None]
mix *= fade

meter = pyln.Meter(SR)
mix = pyln.normalize.loudness(mix, meter.integrated_loudness(mix), -14.0)
peak = np.abs(mix).max()
if peak > 0.89:
    mix = np.tanh(mix / 0.89 * 1.0) * 0.89                    # gentle soft-clip only if a peak exceeds -1 dBFS
os.makedirs(os.path.join(ROOT, 'build'), exist_ok=True)
sf.write(os.path.join(ROOT, 'build/score.wav'), mix, SR, subtype='PCM_24')
print(f'LUFS {meter.integrated_loudness(mix):.1f}, peak {20 * np.log10(np.abs(mix).max()):.1f} dBFS')
