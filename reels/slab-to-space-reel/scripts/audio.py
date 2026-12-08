"""From Slab to Space score: an original composition, synthesised here, so it needs no third-party licence.
120 bpm, 4/4, D major, 20 s. Every cut in build.py falls on a beat (0.5 s); the scenes change on bar lines.

  0 -  6  hook and origin   warm pad and sparse felt piano, filter mostly closed
  6 - 12  transformation    a soft low pulse joins on beats 1 and 3, the piano moves to quarter notes
 12 - 17  reveal            the pulse on every beat, piano in eighths, the pad opens up, a riser from 15 s
 17 - 20  close             the riser cuts, a deep soft hit and the resolving Dmaj9, ringing out under the lock-up

Usage (from the reel folder): python3 scripts/audio.py  ->  build/score.wav (-14 LUFS, peaks under -1 dBFS)
"""
import os
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR, DUR = 48000, 20.0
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
CHORDS = [
    (0.0, 2.0, 47, [59, 62, 66, 69, 73]),     # Bm9
    (2.0, 4.0, 43, [55, 59, 62, 66, 69]),     # Gmaj9
    (4.0, 6.0, 38, [57, 62, 64, 66, 69]),     # Dadd9
    (6.0, 8.0, 45, [57, 62, 64, 69, 71]),     # Asus4(add9)
    (8.0, 10.0, 47, [59, 62, 66, 69, 73]),    # Bm9
    (10.0, 12.0, 43, [55, 59, 62, 66, 71]),   # Gmaj9
    (12.0, 14.0, 42, [57, 61, 62, 66, 69]),   # Dmaj7/F#
    (14.0, 16.0, 40, [55, 59, 62, 66, 71]),   # Em9
    (16.0, 17.0, 45, [55, 57, 62, 64, 69]),   # A7sus4
    (17.0, 20.0, 38, [50, 57, 61, 64, 66, 69]),  # Dmaj9: the reveal
]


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
cut = np.interp(t, [0, 6, 12, 16.9, 17.0, 20], [700, 1100, 1800, 3600, 4200, 2600])
pad_out = np.zeros(N)
blk = 2400
for i in range(0, N, blk):                                     # block-wise time-varying low-pass
    pad_out[i:i + blk] = lp(pad[max(0, i - 4800):i + blk], cut[i])[-(min(blk, N - i)):]
pad = pad_out * np.interp(t, [0, 1.0, 16.9, 17.0, 19.3, 20], [0.55, 0.8, 1.0, 1.15, 0.8, 0.0])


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
for s, e, _, v in CHORDS[:-1]:
    hi = [m + 12 for m in v]                                   # the motif sits an octave above the pad
    step = 1.0 if s < 6 else 0.5 if s < 12 else 0.25           # half notes -> quarters -> eighths
    pattern = [0, 2, 4, 3, 1, 3, 4, 2]
    for j, b in enumerate(np.arange(s, e - 1e-6, step)):
        vel = 0.30 if s < 6 else 0.27 if s < 12 else 0.22 + 0.06 * ((b - 12) / 5)
        if j == 0:
            vel += 0.06                                        # lean on the bar line, where the cuts are
        piano += piano_note(hi[pattern[j % len(pattern)]], b + rng.uniform(0, 0.006), vel)
# the reveal: a rolled Dmaj9 and a high answer
for j, m in enumerate([50, 57, 61, 64, 69, 73, 76]):
    piano += piano_note(m, 17.0 + j * 0.035, 0.42, 3.0)
piano += piano_note(81, 17.75, 0.26, 2.2) + piano_note(78, 18.25, 0.22, 1.7)


# ---------------------------------------------------------------- low pulse (heartbeat), riser and the hit
def thump(v):
    tt = np.arange(int(0.6 * SR)) / SR
    f = 44 + 38 * np.exp(-tt / 0.04)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.26)
    return lp(body, 300) * np.clip(tt / 0.004, 0, 1) * v


pulse = np.zeros(N)
for b in np.arange(6.0, 17.0, 0.5):
    if b < 12 and (b - 6) % 1.0:                               # beats 1 and 3 only, until the reveal scene
        continue
    pulse += place(thump(0.5 + 0.35 * (b - 6) / 11), b)

air = bp(rng.standard_normal(N), 2500, 9000) * 0.012 * np.interp(t, [0, 2, 12, 17, 20], [0.6, 1, 1.4, 1, 0])
riser = bp(rng.standard_normal(N), 700, 8000) * np.interp(t, [15.0, 16.95, 17.0], [0, 1, 0]) ** 2.4 * 0.11

tt = np.arange(int(2.6 * SR)) / SR
hit = place(np.sin(2 * np.pi * np.cumsum(38 + 30 * np.exp(-tt / 0.08)) / SR) * np.exp(-tt / 0.9) * np.clip(tt / 0.003, 0, 1), 17.0, 0.9)


# soft scene bells on the scene changes
def bell(m, start, vel, length=2.0):
    tt = np.arange(int(length * SR)) / SR
    out = sum(a * np.exp(-tt / d) * np.sin(2 * np.pi * hz(m) * r * tt) for r, d, a in
              [(1, 1.2, 1), (2.0, 0.6, 0.3), (3.01, 0.35, 0.15), (4.2, 0.2, 0.1)])
    return place(out * np.clip(tt / 0.002, 0, 1), start, vel)


bells = bell(78, 2.0, 0.10) + bell(76, 6.0, 0.10) + bell(81, 12.0, 0.12) + bell(85, 17.0, 0.14) + bell(90, 17.5, 0.07)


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
fade = np.clip((DUR - t) / 0.6, 0, 1)[:, None]
mix *= fade

meter = pyln.Meter(SR)
mix = pyln.normalize.loudness(mix, meter.integrated_loudness(mix), -14.0)
peak = np.abs(mix).max()
if peak > 0.89:
    mix = np.tanh(mix / 0.89 * 1.0) * 0.89                    # gentle soft-clip only if a peak exceeds -1 dBFS
os.makedirs(os.path.join(ROOT, 'build'), exist_ok=True)
sf.write(os.path.join(ROOT, 'build/score.wav'), mix, SR, subtype='PCM_24')
print(f'LUFS {meter.integrated_loudness(mix):.1f}, peak {20 * np.log10(np.abs(mix).max()):.1f} dBFS')
