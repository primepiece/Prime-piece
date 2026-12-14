"""Rosso Levanto: A Bespoke Commission (v2, faster). 20.6 s, 1080x1920, 30 fps, cut to a 96 bpm score
(one beat = 0.625 s): every cut lands on a beat.

  0.00 - 2.50   the stone     veining close-up, the slab on its A-frame                     "It started with a piece of marble."
  2.50 - 5.00   the design    the concept board, then a push in to option 03, dark bronze     "A client's vision. A bespoke design."
  5.00 - 10.00  the making    one beat each: steel joint, raw frames, the veining, the cut
                              top, the finished frame, the top close-up; then the top
                              lowered onto its frame                                          "Every detail, considered."
  10.00 - 13.75 the reveal    a dip to black and a hit: the pair, the orbit, a corner, the pair "Rosso Levanto. / Dark bronze steel."
  13.75 - 17.50 the home      the client's own photographs                                    "Exactly where they belong."
  17.50 - 20.63 the close     lock-up over the stone, in deep burgundy-black

Only the supplied photographs and footage are used, none generated; the concept boards appear only in the design
section. The grade isolates the stone: everything that is not the burgundy marble loses most of its colour and sits
lower, so the workshop falls back and the Rosso Levanto carries the frame; then a deep S-curve, bronze shadows,
ivory highlights, a soft highlight bloom, vignette and grain.

Usage (from the reel folder):
  NODE_PATH=$(npm root -g) node scripts/render-type.mjs   -> build/type-*.png
  python3 scripts/audio.py                                -> build/score.wav
  python3 scripts/build.py                                -> renders/prime-piece-rosso-levanto-commission_v2.mp4
  python3 scripts/build.py --preview 1 4 ...              -> build/preview/t*.jpg
"""
import os, sys, subprocess
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = lambda *p: os.path.join(ROOT, 'assets', *p)
FPS, W, H = 30, 1080, 1920
B = 0.625                                            # one beat at 96 bpm
DUR = 33 * B                                         # 20.625 s
rng = np.random.default_rng(1503)


def ease(u):
    u = min(max(u, 0.0), 1.0)
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def ease_io(u):                                   # a gentler sine ease for camera moves
    u = min(max(u, 0.0), 1.0)
    return 0.5 - 0.5 * np.cos(np.pi * u)


# ------------------------------------------------------------------ media
def load_img(path):
    return cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2RGB).astype(np.float32)


def load_clip(name):
    path = A('footage', name)
    w, h = 512, 910
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)


PHOTO = {}
CLIP = {}


def photo(name):
    if name not in PHOTO:
        PHOTO[name] = load_img(A('photos', name))
    return PHOTO[name]


def clip(name):
    if name not in CLIP:
        CLIP[name] = load_clip(name)
    return CLIP[name]


def window(src, cx, cy, w, sharpen=0.0):
    """Render the 9:16 window of width w centred on (cx, cy) of src to the full frame, clamped inside src."""
    sh, sw = src.shape[:2]
    w = min(w, sw, sh * 9 / 16)
    h = w * 16 / 9
    cx = min(max(cx, w / 2), sw - w / 2)
    cy = min(max(cy, h / 2), sh - h / 2)
    s = W / w
    M = np.float32([[s, 0, W / 2 - s * cx], [0, s, H / 2 - s * cy]])
    f = cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    if sharpen:
        f = cv2.addWeighted(f, 1 + sharpen, cv2.GaussianBlur(f, (0, 0), 1.5), -sharpen, 0)
    return f


# ------------------------------------------------------------------ shots
# photo: (name, (cx, cy, w) from, (cx, cy, w) to) in source pixels
# video: (name, source in, source out, (cx, cy, w) from, (cx, cy, w) to)
# board: (name, crop rect of the board, focus x, focus y (in the crop), zoom to, spotlight rect (in the crop) or None)
SHOTS = [
    # the stone
    (0 * B, 2 * B, 'video', ('IMG_1472.mp4', 0.3, 2.3, (256, 455, 512), (262, 445, 440))),
    (2 * B, 4 * B, 'video', ('IMG_1471.mp4', 1.0, 3.0, (256, 455, 440), (256, 455, 400))),
    # the design
    (4 * B, 6 * B, 'board', ('concept-board-overview.png', (0, 0, 860, 1024), 430, 470, 1.12, None)),
    (6 * B, 8 * B, 'board', ('concept-board-options.png', (460, 0, 1076, 575), 308, 290, 1.35, (154, 0, 461, 575))),
    # the making, a beat a shot
    (8 * B, 9 * B, 'photo', ('IMG_0182.jpeg', (330, 780, 480), (330, 760, 430))),
    (9 * B, 10 * B, 'photo', ('IMG_0182.jpeg', (590, 880, 864), (590, 860, 800))),
    (10 * B, 11 * B, 'photo', ('IMG_1873.jpeg', (600, 1000, 480), (620, 960, 420))),
    (11 * B, 12 * B, 'photo', ('IMG_1873.jpeg', (600, 1000, 820), (600, 990, 740))),
    (12 * B, 13 * B, 'video', ('IMG_1557.mp4', 0.4, 1.4, (256, 455, 512), (256, 460, 480))),
    (13 * B, 14 * B, 'photo', ('IMG_1503.jpeg', (330, 820, 480), (330, 800, 440))),
    (14 * B, 16 * B, 'video', ('IMG_1556.mp4', 0.9, 2.5, (256, 455, 512), (256, 470, 470))),
    # the reveal
    (16 * B, 18 * B, 'photo', ('IMG_1875.jpeg', (600, 780, 864), (600, 800, 800))),
    (18 * B, 20 * B, 'video', ('IMG_1558.mp4', 2.0, 3.9, (256, 455, 512), (256, 455, 470))),
    (20 * B, 21 * B, 'photo', ('IMG_1874.jpeg', (440, 900, 460), (450, 880, 420))),
    (21 * B, 22 * B, 'photo', ('IMG_1874.jpeg', (640, 768, 864), (640, 780, 820))),
    # the home
    (22 * B, 24 * B, 'photo', ('Lynn_2.jpg', (720, 1000, 1080), (740, 1010, 900))),
    (24 * B, 26 * B, 'photo', ('Lynn_1.jpg', (650, 1100, 900), (650, 860, 900))),
    (26 * B, 28 * B, 'photo', ('Lynn_3.jpg', (950, 800, 820), (960, 780, 700))),
    (28 * B, 33 * B, 'outro', None),
]
# dissolves between consecutive shots, centred on the boundary (seconds); every other boundary is a hard cut
DISSOLVE = {4 * B: 0.25, 22 * B: 0.4, 28 * B: 0.6}
REVEAL = 16 * B                                     # a dip to black just before, a slow 6 % punch-out just after
HOT = {'IMG_1472.mp4', 'IMG_1471.mp4'}
BG = np.array([23, 15, 13], np.float32)            # deep burgundy-black plate behind the boards and the close


def board_frame(name, crop, fx, fy, z1, spot, u):
    key = (name, crop)
    if key not in PHOTO:
        x0, y0, x1, y1 = crop
        PHOTO[key] = load_img(A('concept', name))[y0:y1, x0:x1].copy()
    img = PHOTO[key]
    bh, bw = img.shape[:2]
    z = 1 + (z1 - 1) * ease_io(u)
    k = 980 / bw * z                                # the board sits 980 px wide at the start, 50 px margins
    c = np.array([bw / 2, bh / 2]) * (1 - ease_io(u)) + np.array([fx, fy]) * ease_io(u)
    M = np.float32([[k, 0, W / 2 - k * c[0]], [0, k, H / 2 - k * c[1]]])
    src = img
    if spot is not None:                            # the other frame finishes fall back as we push in to dark bronze
        x0, y0, x1, y1 = spot
        m = np.zeros((bh, bw), np.float32)
        m[y0:y1, x0:x1] = 1
        m = cv2.GaussianBlur(m, (0, 0), 18)
        dim = 1 - 0.5 * ease((u - 0.2) / 0.6) * (1 - m)
        src = img * dim[..., None]
    plate = np.empty((H, W, 3), np.float32)
    plate[:] = BG
    a = cv2.warpAffine(np.ones((bh, bw), np.float32), M, (W, H), flags=cv2.INTER_LINEAR)
    shadow = cv2.GaussianBlur(cv2.warpAffine(np.ones((bh, bw), np.float32), M, (W, H)), (0, 0), 28)
    shadow = np.roll(shadow, 14, 0)
    plate *= (1 - 0.55 * shadow)[..., None]
    f = cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_LANCZOS4)
    return plate * (1 - a[..., None]) + f * a[..., None]


def outro_plate(t):
    # the veining from the opening close-up, slowed right down, held deep in shadow
    frames = clip('IMG_1472.mp4')
    pos = min((2.2 + (t - 28 * B) * 0.35) * 30, len(frames) - 1.001)
    i = int(pos); w = pos - i
    src = frames[i].astype(np.float32) * (1 - w) + frames[i + 1].astype(np.float32) * w
    f = window(src, 256, 455, 400)
    f = cv2.GaussianBlur(f, (0, 0), 7)
    return BG + (f - BG) * 0.15


def shot_frame(shot, t):
    s0, s1, kind, p = shot
    u = (t - s0) / (s1 - s0)
    if kind == 'outro':
        return outro_plate(t)
    if kind == 'board':
        return board_frame(*p, u)
    if kind == 'photo':
        name, a, b = p
        e = ease_io(u)
        cx, cy, w = [a[i] + (b[i] - a[i]) * e for i in range(3)]
        return window(photo(name), cx, cy, w)
    name, i0, i1, a, b = p
    frames = clip(name)
    pos = (i0 + (i1 - i0) * min(max(u, -0.3), 1.3)) * 30
    pos = min(max(pos, 0), len(frames) - 1.001)
    i = int(pos); w = pos - i
    src = frames[i].astype(np.float32) * (1 - w) + frames[i + 1].astype(np.float32) * w
    e = ease_io(u)
    cx, cy, ww = [a[k] + (b[k] - a[k]) * e for k in range(3)]
    f = window(src, cx, cy, ww, sharpen=0.45)
    if name in HOT:                                 # these two clips run hotter than the stills: back to burgundy
        lum = f.mean(2, keepdims=True)
        f = (lum + (f - lum) * 0.80) * 0.88
    return f


# ------------------------------------------------------------------ grade and type
x = np.arange(256, dtype=np.float32) / 255
curve = x + 0.11 * np.sin(2 * np.pi * x) * (1 - x)          # a deeper S-curve than the other reels
LUT = np.stack([0.016 + curve * 0.975, 0.011 + curve * 0.958, 0.009 + curve * 0.925], 1) * 255
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.hypot((xx - W / 2) / (W * 0.62), (yy - H / 2) / (H * 0.62))
VIGNETTE = (1 - 0.40 * np.clip(r - 0.35, 0, 1) ** 1.5 / 0.65 ** 1.5)[..., None]
TOP = (1 - 0.32 * np.exp(-((yy - 330) / 240) ** 2))[..., None]   # a soft editorial shade behind the story line
SHADOW_TINT = np.array([10, 4, -2], np.float32)                  # bronze in the shadows
HIGHLIGHT_TINT = np.array([1.0, 0.982, 0.945], np.float32)       # warm ivory in the highlights


def stone_mask(f):
    """1 on the burgundy marble (red hue, some saturation), 0 elsewhere, softened."""
    hsv = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
    h, s = hsv[..., 0] * 2, hsv[..., 1] / 255                    # hue in degrees, saturation 0..1
    d = np.minimum(np.abs(h - 356), 360 - np.abs(h - 356))
    m = np.clip(1 - (d - 16) / 18, 0, 1) * np.clip((s - 0.16) / 0.16, 0, 1)
    return cv2.GaussianBlur(m, (0, 0), 3)[..., None]


def grade(f):
    f = np.clip(f, 0, 255)
    m = stone_mask(f)
    lum = f.mean(2, keepdims=True)
    rest = (lum + (f - lum) * 0.32) * 0.86                     # everything else: most of its colour out, a little lower
    stone = lum + (f - lum) * 1.04
    f = np.clip(stone * m + rest * (1 - m), 0, 255)
    lo = np.floor(f).astype(np.int32).clip(0, 254); a = f - lo
    out = np.empty_like(f)
    for c in range(3):
        out[..., c] = LUT[lo[..., c], c] * (1 - a[..., c]) + LUT[lo[..., c] + 1, c] * a[..., c]
    l = out.mean(2, keepdims=True) / 255
    out = out + SHADOW_TINT * (1 - l) ** 2
    out = out * (1 + (HIGHLIGHT_TINT - 1) * l)
    bloom = cv2.GaussianBlur(np.clip(out - 190, 0, None), (0, 0), 22)
    return (out + bloom * 0.35) * VIGNETTE * TOP


def load_type(name, shade_amount=0.40):
    rgba = cv2.imread(os.path.join(ROOT, 'build', name), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    al = rgba[..., 3:]
    shade = 1 - shade_amount * np.clip(cv2.GaussianBlur(al[..., 0], (0, 0), 36) * 4.0, 0, 1)[..., None]
    return cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, al, shade


TYPE_TIMES = [('marble', 0.15, 4 * B - 0.1), ('vision', 4 * B + 0.15, 8 * B - 0.1), ('detail', 8 * B + 0.1, 16 * B - 0.15),
              ('reveal', 16 * B + 0.3, 22 * B - 0.1), ('belong', 22 * B + 0.25, 28 * B - 0.1), ('outro', 28 * B + 0.45, 99)]
TYPE = {i: load_type(f'type-{i}.png', 0.0 if i == 'outro' else 0.45) for i, _, _ in TYPE_TIMES}
FADE, OPACITY = 0.3, 0.95


def frame(t):
    i = next(k for k, s in enumerate(SHOTS) if s[0] <= t < s[1])
    f = shot_frame(SHOTS[i], t)
    if REVEAL <= t < REVEAL + 1.2:                  # the reveal lands with a slow punch-out
        z = 1 + 0.06 * (1 - ease_io((t - REVEAL) / 1.2))
        M = np.float32([[z, 0, W / 2 * (1 - z)], [0, z, H / 2 * (1 - z)]])
        f = cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    # dissolves: blend with the neighbour across a boundary
    for b, d in DISSOLVE.items():
        if abs(t - b) < d / 2:
            j = next(k for k, s in enumerate(SHOTS) if s[0] == b)
            a = ease((t - (b - d / 2)) / d)
            f_prev = shot_frame(SHOTS[j - 1], t) if i == j else f
            f_next = f if i == j else shot_frame(SHOTS[j], t)
            f = f_prev * (1 - a) + f_next * a
    f = grade(f)
    if REVEAL - 0.2 <= t < REVEAL:                   # a beat of black before the reveal
        f *= 1 - ease((t - (REVEAL - 0.2)) / 0.12)
    for tid, t0, t1 in TYPE_TIMES:
        if t0 <= t < t1:
            a = ease((t - t0) / (0.8 if tid == 'outro' else FADE)) * (1 - ease((t - (t1 - FADE)) / FADE))
            rgb, al, shade = TYPE[tid]
            dy = int(round((12 if tid == 'outro' else 6) * (1 - a)))
            if dy:
                rgb, al, shade = np.roll(rgb, dy, 0), np.roll(al, dy, 0), np.roll(shade, dy, 0)
            f = f * (1 - (1 - shade) * a)
            f = f * (1 - al * a * OPACITY) + rgb * al * a * OPACITY
    f += cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0, 0), 0.7)[..., None] * 2.6
    return np.clip(f, 0, 255).astype(np.uint8)


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--preview':
        out = os.path.join(ROOT, 'build/preview')
        os.makedirs(out, exist_ok=True)
        for ts in sys.argv[2:]:
            cv2.imwrite(os.path.join(out, f't{float(ts):05.2f}.jpg'), cv2.cvtColor(frame(float(ts)), cv2.COLOR_RGB2BGR))
        sys.exit()
    os.makedirs(os.path.join(ROOT, 'renders'), exist_ok=True)
    silent = os.path.join(ROOT, 'build/video-silent.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
                           '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17',
                           '-pix_fmt', 'yuv420p', silent], stdin=subprocess.PIPE)
    for k in range(int(round(DUR * FPS))):
        ff.stdin.write(frame(k / FPS).tobytes())
    ff.stdin.close(); ff.wait()
    out = os.path.join(ROOT, 'renders/prime-piece-rosso-levanto-commission_v2.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', os.path.join(ROOT, 'build/score.wav'),
                    '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest',
                    '-movflags', '+faststart', out], check=True)
    print('wrote', out)
