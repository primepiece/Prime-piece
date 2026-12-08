"""From Slab to Space: 20 s Instagram Reel, 1080x1920, 30 fps, cut to a 120 bpm score (one beat = 0.5 s).

Every shot is the supplied photo or clip, only cropped, scaled and moved (slow pushes and pans), with one light,
consistent grade over the whole film. The stone is never retouched or regenerated.

  0.0 -  2.0  Hook       lamp close-up: from the veining, tilting up to the glowing lamp     "It started with a slab."
  2.0 -  6.0  Origin     the slab on the crane: wide push-in, then a pan along the veining   "One extraordinary / piece of nature."
  6.0 - 12.0  Transform  the workshop clip (each piece, cut on the beat), then a close crop of each    "One slab. / Two individual pieces."
 12.0 - 17.0  Reveal     the client's alcove (cropped clear of the model plane and the
                         mirror reflection), then a slow push into the lamp-lit veining      "Made for your space."
 17.0 - 20.0  Close      the stone, softly darkened, with the PRIME PIECE lock-up

Usage (from the reel folder):
  python3 scripts/build.py                  -> build/video-silent.mp4
  python3 scripts/build.py --preview 0 3.5  -> build/preview/t*.png
"""
import os, sys, subprocess
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS, W, H, DUR = 30, 1080, 1920, 20.0
rng = np.random.default_rng(5)


def load(name):
    return cv2.cvtColor(cv2.imread(os.path.join(ROOT, 'assets/photos', name)), cv2.COLOR_BGR2RGB).astype(np.float32)


IMG = {k: load(f) for k, f in [('lamp', 'lamp-closeup.webp'), ('crane1', 'slab-crane-1.webp'), ('crane2', 'slab-crane-2.webp'),
                               ('banded', 'piece-banded.jpg'), ('burgundy', 'piece-burgundy.jpg'), ('alcove', 'interior-wide.jpg')]}

# the workshop clip, 512x910, 4.8 s at 30 fps
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(ROOT, 'assets/footage/workshop-two-pieces.mp4'),
                      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
CLIP = np.frombuffer(raw, np.uint8).reshape(-1, 910, 512, 3)


def ease(u):                                   # cubic ease in-out
    u = min(max(u, 0.0), 1.0)
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def ease_io2(u):                               # gentler (sine) ease in-out, for the long drifts
    u = min(max(u, 0.0), 1.0)
    return 0.5 - 0.5 * np.cos(np.pi * u)


# Shots: (start, end, source, [(t, cx, cy, w), ...]). A keyframe frames a window of source width w (height w*16/9)
# centred on (cx, cy) in source pixels; the camera moves between keyframes with a sine ease.
# 'clip@<in>' takes its frame from the workshop video at source time <in> + (t - start). The clip's own whip-pan
# between the pieces (about 2.2-3.1 s) is left out: a clean cut on the beat replaces it.
SHOTS = [
    (0.0, 2.0, 'lamp',     [(0.0, 830, 960, 270), (2.0, 730, 830, 420)]),        # veining, tilting up to the lamp's glow
    (2.0, 4.0, 'crane2',   [(2.0, 800, 1000, 1125), (4.0, 790, 1080, 1000)]),    # the slab on the crane: scale
    (4.0, 6.4, 'crane1',   [(4.0, 470, 1260, 600), (6.4, 1010, 1250, 560)]),     # along the red vein
    (6.0, 8.0, 'clip@0.10', [(6.0, 256, 390, 420), (8.0, 256, 385, 408)]),      # the workshop: piece one
    (8.0, 9.0, 'clip@3.70', [(8.0, 270, 385, 408), (9.0, 270, 380, 400)]),      # ... and piece two, once the camera settles
    (9.0, 10.5, 'burgundy', [(9.0, 430, 790, 400), (10.5, 560, 780, 384)]),     # close: the burgundy pocket
    (10.5, 12.4, 'banded', [(10.5, 500, 770, 340), (12.4, 680, 765, 326)]),     # close: the bands
    (12.0, 14.9, 'alcove', [(12.0, 560, 1125, 462), (14.9, 590, 1080, 420)]),   # the client's alcove
    (14.5, 20.0, 'lamp',   [(14.5, 640, 760, 640), (20.0, 810, 940, 320)]),     # push into the veining (ends where it began)
]
# Dissolves (start, length): where a shot overlaps the next, the next fades in over this window. Others are cuts.
DISSOLVES = {6.0: 0.4, 12.0: 0.4, 14.5: 0.4}

# Captions: (group, in, out). Each fades in over 0.35 s with a 12 px rise and out over 0.3 s; the hook is up from frame 0.
CAPTIONS = [('started', 0.0, 1.85), ('nature', 2.25, 5.75), ('two', 6.6, 11.8), ('space', 12.5, 16.7), ('brand', 17.4, 20.0)]
TYPE = {}
for cid, _, _ in CAPTIONS:
    rgba = cv2.imread(os.path.join(ROOT, f'build/type-{cid}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    TYPE[cid] = (cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, rgba[..., 3:])
# a soft, wide shade under each caption (its own letters, blurred far out), so it reads on bright stone and sky
SHADE = {cid: 1 - 0.42 * np.clip(cv2.GaussianBlur(al[..., 0], (0, 0), 46) * 4.0, 0, 1)[..., None]
         for cid, (_, al) in TYPE.items()}

# ---- grade: a light S-curve with lifted, warm blacks and creamy highlights, saturation -6 %, applied to every shot
x = np.arange(256, dtype=np.float32) / 255
curve = x + 0.06 * np.sin(2 * np.pi * x) * (1 - x) * 1.2                 # gentle S
LUT = np.stack([0.018 + curve * (1 - 0.018 - 0.012),                       # R: blacks lifted slightly warm
                0.014 + curve * (1 - 0.014 - 0.018),
                0.010 + curve * (1 - 0.010 - 0.030)], 1) * 255             # B: highlights a touch cream
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.hypot((xx - W / 2) / (W * 0.62), (yy - H * 0.5) / (H * 0.62))
VIGNETTE = (1 - 0.22 * np.clip(r - 0.45, 0, 1) ** 1.5 / 0.55 ** 1.5)[..., None]
TOP = (1 - 0.20 * np.clip(1 - yy / 760, 0, 1) ** 1.8)[..., None]           # soft shade behind the captions


def grade(f):
    f = np.clip(f, 0, 255)
    idx = f / 255 * 255
    lo = np.floor(idx).astype(np.int32).clip(0, 254); a = idx - lo
    out = np.empty_like(f)
    for c in range(3):
        out[..., c] = LUT[lo[..., c], c] * (1 - a[..., c]) + LUT[lo[..., c] + 1, c] * a[..., c]
    lum = out.mean(2, keepdims=True)
    return lum + (out - lum) * 0.94


def window(t, kf):
    for a, b in zip(kf, kf[1:]):
        if t <= b[0] or b is kf[-1]:
            u = ease_io2((t - a[0]) / (b[0] - a[0]))
            return [a[i] + (b[i] - a[i]) * u for i in range(1, 4)]


def shot_frame(shot, t):
    s0, s1, key, kf = shot
    cx, cy, w = window(t, kf)
    if key.startswith('clip@'):
        k = min(int(round((float(key[5:]) + t - s0) * 30)), len(CLIP) - 1)
        src = CLIP[k].astype(np.float32)
    else:
        src = IMG[key]
    s = W / w
    M = np.float32([[s, 0, W / 2 - s * cx], [0, s, H / 2 - s * cy]])
    if s < 0.8:                                       # downscaling: pre-filter so fine veining doesn't alias
        src = cv2.GaussianBlur(src, (0, 0), 0.42 / s)
    f = cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    if s > 1.6:                                       # enlarged crops: a light unsharp mask restores the veining's edge
        f = cv2.addWeighted(f, 1.4, cv2.GaussianBlur(f, (0, 0), 2.0), -0.4, 0)
    return f


def frame(t):
    active = [sh for sh in SHOTS if sh[0] <= t < sh[1]] or [SHOTS[-1]]
    f = shot_frame(active[0], t)
    if len(active) > 1:                               # inside a dissolve: blend in the next shot
        nxt = active[1]
        a = ease((t - nxt[0]) / DISSOLVES.get(nxt[0], 1e-6))
        f = f * (1 - a) + shot_frame(nxt, t) * a if a < 1 else shot_frame(nxt, t)
    f = grade(f) * VIGNETTE * TOP
    # the close: the stone softly darkens and blurs a touch behind the lock-up
    if t >= 17.0:
        d = ease((t - 17.0) / 0.9)
        soft = cv2.GaussianBlur(f, (0, 0), 3.0)
        f = (f * (1 - d * 0.5) + soft * d * 0.5) * (1 - 0.62 * d)
    for cid, t0, t1 in CAPTIONS:
        if t0 <= t < t1:
            a = 1.0 if t0 == 0 else ease((t - t0) / 0.35)
            if t1 < DUR:
                a *= 1 - ease((t - (t1 - 0.3)) / 0.3)
            rgb, al = TYPE[cid]
            dy = int(round(12 * (1 - a))) if t < t0 + 0.35 and t0 > 0 else 0
            if dy:
                rgb, al = np.roll(rgb, dy, 0), np.roll(al, dy, 0)
            f = f * (1 - (1 - SHADE[cid]) * a * (0 if cid == 'brand' else 1))
            f = f * (1 - al * a) + rgb * al * a
    f += cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0, 0), 0.7)[..., None] * 2.6   # fine grain
    return np.clip(f, 0, 255).astype(np.uint8)


if __name__ == '__main__':
    out = os.path.join(ROOT, 'build')
    if '--preview' in sys.argv:
        os.makedirs(os.path.join(out, 'preview'), exist_ok=True)
        for a in sys.argv[sys.argv.index('--preview') + 1:]:
            cv2.imwrite(os.path.join(out, 'preview', f't{float(a):05.2f}.jpg'), cv2.cvtColor(frame(float(a)), cv2.COLOR_RGB2BGR))
        sys.exit()
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                           '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
                           '-movflags', '+faststart', os.path.join(out, 'video-silent.mp4')], stdin=subprocess.PIPE)
    for i in range(int(round(DUR * FPS))):
        ff.stdin.write(frame(i / FPS).tobytes())
        if i % 60 == 0:
            print(f'{i / FPS:.0f}s', flush=True)
    ff.stdin.close()
    ff.wait()
    print('wrote build/video-silent.mp4')
