"""Synthesises the reel's sound: a quiet pad and felt-piano bed, plus three sound-design cues.
Everything is generated here, so there is nothing to license.

Usage (from the reel folder): python3 scripts/audio.py
Writes build/mix.wav (bed + sound design, -14 LUFS) and build/sfx-only.wav (the same cues at the
same gain, no music) for adding a track from Instagram's library instead.
"""
import os
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 48000
DUR = 9.5
CUT_1, CUT_2 = 83 / 30, 158 / 30        # matches build.py
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(11)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def stereo(l, r=None):
    return np.stack([l, l if r is None else r], 1)


# ---------------------------------------------------------------- pad
CHORDS = [  # (start, end, midi notes)
    (0.0, CUT_1, [43, 50, 59, 66, 69]),          # G maj9
    (CUT_1, CUT_2, [45, 52, 55, 59, 62]),        # A11 (suspended, leaning to D)
    (CUT_2, DUR, [38, 45, 54, 64, 69]),          # D add9, resolves on the cut to both pieces
]


def pad_voice(f, detune_cents):
    out = np.zeros(N)
    for k in range(1, 7):
        fk = f * k * 2 ** (detune_cents / 1200)
        vib = 0.0015 * np.sin(2 * np.pi * 0.23 * t + k)
        out += np.sin(2 * np.pi * fk * t * (1 + vib) + rng.uniform(0, 6.28)) / k ** 1.8
    return out


pad = np.zeros((N, 2))
XF = 0.30
for i, (a, b, notes) in enumerate(CHORDS):
    env = np.ones(N)
    if i == 0:
        env *= np.clip(t / 0.03, 0, 1)                                  # already playing on frame one
    else:
        env *= np.sin(0.5 * np.pi * np.clip((t - (a - XF / 2)) / XF, 0, 1))
    if i < len(CHORDS) - 1:
        env *= np.cos(0.5 * np.pi * np.clip((t - (b - XF / 2)) / XF, 0, 1))
    else:
        env *= np.exp(-np.clip(t - (b + 1.2), 0, None) * 1.4)          # long ring-out
    for m in notes:
        gain = 1.0 if m < 50 else 0.6
        pad[:, 0] += gain * env * pad_voice(hz(m), -4)
        pad[:, 1] += gain * env * pad_voice(hz(m), +4)
# slow breathing swell; a little brighter as the light crosses the vein
pad *= (0.85 + 0.15 * np.sin(2 * np.pi * t / 6.0 - 1.2))[:, None]
pad = np.stack([lp(pad[:, c], 1800) for c in range(2)], 1)


# ---------------------------------------------------------------- felt piano
def felt(m, start, vel):
    f = hz(m)
    n = np.zeros(N)
    tt = t - start
    on = tt >= 0
    for k in range(1, 9):
        fk = f * k * np.sqrt(1 + 0.0004 * k * k)
        n[on] += np.sin(2 * np.pi * fk * tt[on]) * np.exp(-tt[on] * (0.9 + 0.7 * k)) / k ** 1.3
    n *= np.clip(tt / 0.008, 0, 1)
    return vel * lp(n, 2600)


NOTES = [(66, 0.00, 0.55), (69, 1.38, 0.45), (71, CUT_1, 0.45), (69, 4.02, 0.40),
         (50, CUT_2, 0.55), (66, CUT_2 + 0.02, 0.55), (69, 6.90, 0.25)]
piano = sum(felt(m, s, v) for m, s, v in NOTES)
piano = stereo(piano * 0.95, piano)


# ---------------------------------------------------------------- sound design
def air_swell():
    x = bp(rng.standard_normal(N), 3000, 9000)
    env = np.clip((t - 0.4) / (CUT_1 - 0.4), 0, 1) ** 2.2
    env *= np.exp(-np.clip(t - CUT_1, 0, None) / 0.12)
    return x * env


def satin_rustle():
    x = bp(rng.standard_normal(N), 1500, 7000)
    mod = np.abs(lp(rng.standard_normal(N), 35))
    mod /= mod.max()
    tt = t - (CUT_1 - 0.04)
    env = np.where(tt >= 0, np.clip(tt / 0.02, 0, 1) * np.exp(-np.clip(tt, 0, None) / 0.13), 0)
    return x * mod * env


def stone_knock():
    tt = t - CUT_2
    on = tt >= 0
    x = np.zeros(N)
    for f, d, a in [(420, 0.06, 0.8), (1180, 0.09, 1.0), (2440, 0.05, 0.55), (3610, 0.035, 0.35), (5150, 0.025, 0.2)]:
        x[on] += a * np.sin(2 * np.pi * f * tt[on]) * np.exp(-tt[on] / d)
    click = np.zeros(N)
    i0 = int(CUT_2 * SR)
    click[i0:i0 + 96] = rng.standard_normal(96) * np.hanning(96)
    x += 0.6 * bp(click, 800, 6000)
    return lp(x * np.clip(tt / 0.0015, 0, 1) * on, 4500)


sfx = stereo(0.020 * air_swell()) + stereo(0.060 * satin_rustle()) + stereo(0.045 * stone_knock())


# ---------------------------------------------------------------- room + mix
def room(x, mix):
    L = int(0.7 * SR)
    tt = np.arange(L) / SR
    out = np.empty_like(x)
    for c in range(2):
        ir = lp(rng.standard_normal(L), 5000) * np.exp(-tt / 0.18)
        ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = x[:, c] + mix * fftconvolve(x[:, c], ir)[:N]
    return out


music = room(0.030 * pad + 0.11 * piano, 0.35)
sfx = room(sfx, 0.25)
tail = np.clip((DUR - t) / 0.6, 0, 1)[:, None] ** 1.5       # near-silent at 9.5 s, so the loop restarts cleanly
music *= tail
sfx *= tail

meter = pyln.Meter(SR)
mix = music + sfx
gain = 10 ** ((-14.0 - meter.integrated_loudness(mix)) / 20)
mix *= gain
sfx_only = sfx * gain
peak_db = 20 * np.log10(np.abs(mix).max())
if peak_db > -1.5:                                            # keep true peak under -1 dBTP
    g = 10 ** ((-1.5 - peak_db) / 20)
    mix *= g
    sfx_only *= g
os.makedirs(os.path.join(ROOT, 'build'), exist_ok=True)
sf.write(os.path.join(ROOT, 'build/mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
sf.write(os.path.join(ROOT, 'build/sfx-only.wav'), sfx_only.astype(np.float32), SR, subtype='PCM_24')
print('mix LUFS %.1f, sample peak %.1f dBFS' % (meter.integrated_loudness(mix), 20 * np.log10(np.abs(mix).max())))

if os.environ.get('STEMS'):
    for name, x in [('pad', 0.030 * pad * gain), ('piano', 0.11 * piano * gain), ('sfx', sfx_only)]:
        print('%-6s peak %6.1f dBFS  rms %6.1f dBFS' % (name, 20 * np.log10(np.abs(x).max()), 10 * np.log10((x ** 2).mean())))
