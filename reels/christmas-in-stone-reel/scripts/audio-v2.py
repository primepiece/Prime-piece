"""Christmas in Stone, v2 score: an original piece for piano and strings in 3/4 at 72 bpm.
Each bar lasts 2.5 s, so the bar lines fall on the picture's beats: the cut to the ivory piece (2.5 s), the start
of the reveal (5.0 s) and the headline landing on the resolving chord (7.5 s). Everything is synthesised here,
so the music is original to this reel and needs no third-party licence.

Usage (from the reel folder): python3 scripts/audio-v2.py  ->  build/v2/mix.wav (-14 LUFS, peaks under -1 dBFS)
"""
import os
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR, DUR = 48000, 10.5
N = int(SR * DUR)
t = np.arange(N) / SR
BEAT = 60 / 72
BAR = 3 * BEAT                                    # 2.5 s
rng = np.random.default_rng(23)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def at(bar, beat=1.0):
    return bar * BAR + (beat - 1) * BEAT


def lp(x, f, o=2):
    return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi, o=2):
    return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)


# ---------------------------------------------------------------- piano
def piano_note(m, start, vel, end):
    """Felt piano: inharmonic partials, three slightly detuned strings, two-stage decay, soft hammer."""
    f0 = hz(m)
    i0, i1 = int(start * SR), min(N, int((end + 0.25) * SR))
    tt = np.arange(i1 - i0) / SR
    out = np.zeros_like(tt)
    bright = 0.55 + 0.45 * vel
    for k in range(1, 13):
        fk = f0 * k * np.sqrt(1 + 0.00035 * k * k)
        if fk > 9000:
            break
        amp = bright ** (k - 1) / k ** 1.05
        tau1 = 0.45 / (1 + 0.3 * k) * (440 / f0) ** 0.3
        tau2 = 3.2 / (1 + 0.15 * k) * (440 / f0) ** 0.4
        env = 0.72 * np.exp(-tt / tau1) + 0.28 * np.exp(-tt / tau2)
        for c in (-0.7, 0.0, 0.7):                 # three strings, a cent or so apart
            out += amp / 3 * env * np.sin(2 * np.pi * fk * 2 ** (c / 1200) * tt + rng.uniform(0, 6.3))
    out *= np.clip(tt / 0.004, 0, 1)
    hammer = lp(rng.standard_normal(len(tt)) * np.exp(-tt / 0.004), 2500) * 0.08
    out += hammer
    damp = np.clip(1 - (tt - (end - start)) / 0.25, 0, 1)       # pedal lifts at the next bar line
    out *= damp
    out = lp(out, 2200 + 2500 * vel)                              # felt: softer when played softly
    full = np.zeros(N)
    full[i0:i1] = vel * out
    return full


# (midi, bar, beat, velocity). Bar 0 Gmaj9 | bar 1 Em9 | bar 2 Asus4 -> A7 | bar 3 Dmaj9
PIANO = [
    (43, 0, 1, 0.42), (62, 0, 2, 0.24), (66, 0, 2.04, 0.22), (69, 0, 2.08, 0.22), (78, 0, 1, 0.50), (76, 0, 3, 0.36),
    (40, 1, 1, 0.42), (55, 1, 2, 0.24), (59, 1, 2.04, 0.22), (62, 1, 2.08, 0.22), (74, 1, 1, 0.48), (71, 1, 3, 0.34),
    (45, 2, 1, 0.46), (62, 2, 2, 0.26), (64, 2, 2.04, 0.24), (67, 2, 2.08, 0.24), (76, 2, 1, 0.52),
    (61, 2, 3, 0.24), (73, 2, 3, 0.40),
    (38, 3, 1, 0.50), (50, 3, 1, 0.34), (54, 3, 2, 0.26), (57, 3, 2.04, 0.24), (61, 3, 2.08, 0.24), (64, 3, 2.12, 0.22),
    (78, 3, 1, 0.56), (76, 3, 3, 0.30),
]
piano = np.zeros(N)
for m, bar, beat, vel in PIANO:
    s = at(bar, beat)
    end = DUR if bar == 3 else at(bar + 1)
    piano += piano_note(m, s, vel, end)


# ---------------------------------------------------------------- strings
def string_voice(m, start, end, level_fn):
    """Ensemble strings: six detuned band-limited saws with delayed vibrato, slow bow attack and release."""
    f0 = hz(m)
    i0, i1 = max(0, int((start - 0.35) * SR)), min(N, int((end + 0.6) * SR))
    tt = np.arange(i1 - i0) / SR + (i0 / SR)
    out = np.zeros(i1 - i0)
    for v in range(6):
        det = 2 ** (rng.uniform(-7, 7) / 1200)
        vib_rate, ph = rng.uniform(4.8, 5.8), rng.uniform(0, 6.3)
        vib = 1 + 0.0022 * np.clip((tt - start - 0.35) / 0.6, 0, 1) * np.sin(2 * np.pi * vib_rate * tt + ph)
        phase = 2 * np.pi * np.cumsum(f0 * det * vib) / SR
        for k in range(1, 30):
            if f0 * k > 6000:
                break
            out += np.sin(k * phase + rng.uniform(0, 6.3)) / k
    env = np.clip((tt - (start - 0.35)) / 0.7, 0, 1) ** 1.5 * np.clip((end + 0.6 - tt) / 0.6, 0, 1)
    out = bp(out * env * level_fn(tt), 180, 3200) / 6
    full = np.zeros(N)
    full[i0:i1] = out
    return full


def swell(tt):
    """Strings enter quietly in bar 2, build through the reveal and arrive with the headline at 7.5 s."""
    return np.interp(tt, [0, 2.5, 5.0, 7.3, 7.6, 9.5, 10.5], [0.25, 0.35, 0.55, 1.0, 0.95, 0.6, 0.4])


STRINGS = [  # (midi, start, end)
    (55, 0.0, at(1)), (62, 0.0, at(1)),                                     # bar 0: G3 D4, barely there
    (52, at(1), at(2)), (59, at(1), at(2)), (67, at(1), at(2)),             # bar 1: E3 B3 G4
    (45, at(2), at(3)), (52, at(2), at(3)), (62, at(2), at(2, 3)), (61, at(2, 3), at(3)), (67, at(2), at(3)),  # Asus4 -> A7
    (38, at(3), DUR), (50, at(3), DUR), (57, at(3), DUR), (66, at(3), DUR), (69, at(3), DUR),                # Dmaj
]
strings = sum(string_voice(m, s, e, swell) for m, s, e in STRINGS)


# ---------------------------------------------------------------- ambience
room_tone = lp(hp(rng.standard_normal(N), 120), 900) * 0.004
air = bp(rng.standard_normal(N), 2500, 8000)
air *= np.interp(t, [0, 4.6, 5.0, 6.0, 6.6, 7.2, DUR], [0, 0, 0.25, 1.0, 0.6, 0, 0]) * 0.010   # breath of air on the pull-back


# ---------------------------------------------------------------- hall reverb + mix
def hall(x, rt60=2.4, predelay=0.025):
    L = int((rt60 + 0.3) * SR)
    tt = np.arange(L) / SR
    out = np.zeros((N, 2))
    for c in range(2):
        noise = rng.standard_normal(L)
        ir = np.concatenate([lp(noise[:L // 6], 7000), lp(noise[L // 6:], 3500)]) * np.exp(-tt * 6.9 / rt60)
        ir[:int(predelay * SR)] = 0
        ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = fftconvolve(x, ir)[:N]
    return out


def pan(x, p):                     # p in -1..1, constant power
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


dry = pan(piano, -0.12) * 1.0 + pan(strings, 0.15) * 0.55 + np.stack([room_tone, room_tone[::-1]], 1) + pan(air, 0.0)
wet = 0.42 * hall(piano) + 0.6 * hall(strings)
mix = dry + wet
mix *= np.clip((DUR - t) / 0.45, 0, 1)[:, None] ** 1.3      # near-silent at the end so the loop restarts cleanly
mix *= np.clip(t / 0.01, 0, 1)[:, None]

meter = pyln.Meter(SR)
mix *= 10 ** ((-14.0 - meter.integrated_loudness(mix)) / 20)
pk = np.abs(mix).max()
if pk > 10 ** (-1.5 / 20):                                    # gentle soft-clip only on the very top
    th = 10 ** (-3 / 20)
    mix = np.where(np.abs(mix) > th, np.sign(mix) * (th + (1 - th) * np.tanh((np.abs(mix) - th) / (1 - th))), mix)
    mix *= 10 ** (-1.5 / 20) / np.abs(mix).max() if np.abs(mix).max() > 10 ** (-1.5 / 20) else 1
os.makedirs(os.path.join(ROOT, 'build/v2'), exist_ok=True)
sf.write(os.path.join(ROOT, 'build/v2/mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print('LUFS %.1f  peak %.1f dBFS' % (meter.integrated_loudness(mix), 20 * np.log10(np.abs(mix).max())))
