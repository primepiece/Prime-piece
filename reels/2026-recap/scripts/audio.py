"""Prime Piece 2026 recap score: an original composition, synthesised here, so it needs no third-party licence.
120 bpm, 4/4, D major, 12 s. Built from the From Slab to Space score (same pad, felt piano, pulse and bells), re-cut
to the recap: every cut in the film sits on one of its beats or half-beats.

  0.0 - 1.0   hook           filtered Bm9 under "2026", a riser into the first cut
  1.0         first cut      a deep hit; the pulse and eighth-note piano start: Made by hand.
  3.5, 6.0    chapter turns  softer hits and a bell; the pulse drives on, with a tick on every eighth
  8.5         the moment     the drums drop away, a rolled Gmaj9 and the pad opens for the Christmas table
  10.0 - 12.0 the close      the resolving Dmaj9 and a high answer ring out under the lock-up

Usage (from the reel folder): python3 scripts/audio.py  ->  build/score.wav (-14 LUFS, peaks under -1 dBFS)
"""
import os
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR, DUR = 48000, 12.0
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
    (0.0, 1.0, 47, [59, 62, 66, 69, 73]),       # Bm9: the hook
    (1.0, 2.25, 43, [55, 59, 62, 66, 69]),      # Gmaj9: made by hand
    (2.25, 3.5, 45, [57, 61, 64, 66, 69]),      # A6
    (3.5, 4.75, 38, [57, 62, 64, 66, 69]),      # Dadd9: made to gather
    (4.75, 6.0, 47, [59, 62, 66, 69, 73]),      # Bm9
    (6.0, 7.25, 43, [55, 59, 62, 66, 71]),      # Gmaj9: made for your space
    (7.25, 8.5, 45, [55, 57, 62, 64, 69]),      # A7sus4: tension into the moment
    (8.5, 10.0, 43, [55, 59, 62, 66, 71]),      # Gmaj9: the Christmas table
    (10.0, 12.0, 38, [50, 57, 61, 64, 66, 69]),  # Dmaj9: the lock-up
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
cut = np.interp(t, [0, 0.95, 1.0, 8.4, 8.5, 10.0, 12.0], [700, 1500, 2600, 3200, 3800, 4000, 2600])
pad_out = np.zeros(N)
blk = 2400
for i in range(0, N, blk):                                     # block-wise time-varying low-pass
    pad_out[i:i + blk] = lp(pad[max(0, i - 4800):i + blk], cut[i])[-(min(blk, N - i)):]
pad = pad_out * np.interp(t, [0, 0.4, 0.95, 1.0, 8.4, 8.5, 11.3, 12.0], [0.6, 0.85, 1.0, 0.9, 1.0, 1.3, 0.8, 0.0])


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
for s, e, _, v in CHORDS[1:-2]:
    hi = [m + 12 for m in v]                                   # the motif sits an octave above the pad
    step = 0.25                                                # eighths throughout: it moves
    pattern = [0, 2, 4, 3, 1, 3, 4, 2]
    for j, b in enumerate(np.arange(s, e - 1e-6, step)):
        vel = 0.24 + 0.04 * min(b / 8, 1)
        if j == 0:
            vel += 0.06                                        # lean on the bar line, where the cuts are
        piano += piano_note(hi[pattern[j % len(pattern)]], b + rng.uniform(0, 0.006), vel)
# the moment and the close: rolled chords and a high answer
for j, m in enumerate([43, 55, 59, 62, 66, 71, 74]):
    piano += piano_note(m, 8.5 + j * 0.04, 0.4, 2.0)
for j, m in enumerate([50, 57, 61, 64, 69, 73, 76]):
    piano += piano_note(m, 10.0 + j * 0.035, 0.42, 2.0)
piano += piano_note(81, 10.5, 0.24, 1.4) + piano_note(78, 11.0, 0.2, 1.0)


# ---------------------------------------------------------------- low pulse (heartbeat), riser and the hit
def thump(v):
    tt = np.arange(int(0.6 * SR)) / SR
    f = 44 + 38 * np.exp(-tt / 0.04)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.26)
    return lp(body, 300) * np.clip(tt / 0.004, 0, 1) * v


pulse = np.zeros(N)
for b in np.arange(1.0, 8.5, 0.5):                            # every beat through the three chapters
    pulse += place(thump(0.55 + 0.2 * ((b - 1.0) % 2.5) / 2.5), b)


def tick(v):                                                   # a soft closed-hat tick on the eighths
    tt = np.arange(int(0.06 * SR)) / SR
    return hp(rng.standard_normal(len(tt)), 7000) * np.exp(-tt / 0.012) * v


ticks = np.zeros(N)
for j, b in enumerate(np.arange(1.0, 8.5, 0.25)):
    ticks += place(tick(0.10 if j % 2 else 0.06), b)
pulse += ticks

air = bp(rng.standard_normal(N), 2500, 9000) * 0.012 * np.interp(t, [0, 0.95, 1.0, 12.0], [1.2, 1.4, 0.6, 0])
riser = bp(rng.standard_normal(N), 700, 8000) * (np.interp(t, [0.0, 0.97, 1.0], [0, 1, 0]) ** 2.4 * 0.12 +
                                                  np.interp(t, [7.5, 8.47, 8.5], [0, 1, 0]) ** 2.4 * 0.08)

tt = np.arange(int(2.6 * SR)) / SR
boom = np.sin(2 * np.pi * np.cumsum(38 + 30 * np.exp(-tt / 0.08)) / SR) * np.exp(-tt / 0.9) * np.clip(tt / 0.003, 0, 1)
hit = place(boom, 1.0, 0.9) + place(boom, 3.5, 0.45) + place(boom, 6.0, 0.45) + place(boom, 8.5, 0.7) + place(boom, 10.0, 0.4)


# soft scene bells on the scene changes
def bell(m, start, vel, length=2.0):
    tt = np.arange(int(length * SR)) / SR
    out = sum(a * np.exp(-tt / d) * np.sin(2 * np.pi * hz(m) * r * tt) for r, d, a in
              [(1, 1.2, 1), (2.0, 0.6, 0.3), (3.01, 0.35, 0.15), (4.2, 0.2, 0.1)])
    return place(out * np.clip(tt / 0.002, 0, 1), start, vel)


bells = bell(78, 1.0, 0.09) + bell(81, 3.5, 0.1) + bell(83, 6.0, 0.1) + bell(85, 8.5, 0.13) + bell(90, 10.0, 0.11) + bell(86, 10.5, 0.06)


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
