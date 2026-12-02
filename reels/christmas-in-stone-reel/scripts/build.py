"""Builds the Christmas in Stone reel frames and encodes the video track.

Usage (from the reel folder):
  python3 scripts/build.py --preview      # writes key frames to build/preview/
  python3 scripts/build.py                # writes build/video.mp4 (no audio)

The stone is never regenerated or retouched: each still is only scaled (one resample per frame),
and the light-pool grade is masked off the discs so the veining and engraving keep their exposure.
"""
import os, sys, subprocess
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H, FPS = 1080, 1920, 30
N_FRAMES = 285                      # 9.5 s
CUT_1, CUT_2, TITLE_ON = 83, 158, 173   # 2.77 s, 5.27 s, 5.77 s
# Linear-light gain (R, G, B) on the linen outside the light pool: about 4:1 contrast for the ivory type,
# slightly warmer than neutral so the shadowed linen stays taupe rather than grey.
DARK_LIN = np.array([0.27, 0.25, 0.22], np.float32)
rng = np.random.default_rng(7)


def load(name):
    return cv2.cvtColor(cv2.imread(os.path.join(ROOT, 'assets/stills', name)), cv2.COLOR_BGR2RGB).astype(np.float32)


IVORY = load('ivory-ribbon.webp')        # 1092 x 1092
BURG = load('burgundy-ribbon.webp')      # 1254 x 1254
# Disc circles in source pixels (Hough fit, checked visually): cx, cy, r
IV_C = (529.5, 537.5, 358.2)
BU_C = (615.5, 650.5, 414.1)


# ---------------------------------------------------------------- helpers
def srgb2lin(x):
    x = x / 255.0
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def lin2srgb(x):
    x = np.clip(x, 0, 1)
    return 255.0 * np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def m3(m):
    return np.vstack([m, [0, 0, 1]])


def place(src_c, dst_xy, r_dst):
    """Affine (2x3) mapping a source disc centre to dst_xy with the disc radius r_dst."""
    cx, cy, r = src_c
    s = r_dst / r
    return np.array([[s, 0, dst_xy[0] - s * cx], [0, s, dst_xy[1] - s * cy]], np.float32), s


def zoom(z, a):
    return np.array([[z, 0, a[0] * (1 - z)], [0, z, a[1] * (1 - z)]], np.float32)


def highpass(gray, sigma=6):
    return gray - cv2.GaussianBlur(gray, (0, 0), sigma)


def gray(img):
    return img @ np.array([0.299, 0.587, 0.114], np.float32)


# Linen-only regions of each still (outside disc, ribbon and stands), in source px: (y0, y1, x0, x1)
LINEN_REGIONS = [(BURG, (0, 100, 0, 1254)), (BURG, (0, 1254, 0, 180)), (BURG, (0, 1254, 1060, 1254)),
                 (IVORY, (0, 100, 0, 1092)), (IVORY, (0, 1092, 0, 160)), (IVORY, (0, 1092, 905, 1092))]
LINEN_HP = [highpass(gray(img))[y0:y1, x0:x1] for img, (y0, y1, x0, x1) in LINEN_REGIONS]


def linen_detail(h, w, scale, target_std):
    """Linen weave texture made from random patches of the stills' own linen, blended so it keeps its contrast."""
    S = 96
    P = max(16, int(round(S * scale)))
    step = int(P * 0.55)
    win = np.outer(np.hanning(P + 2)[1:-1], np.hanning(P + 2)[1:-1]).astype(np.float32)
    acc = np.zeros((h + 2 * P, w + 2 * P), np.float32)
    w2 = np.full_like(acc, 1e-6)
    for y in range(0, h + P, step):
        for x in range(0, w + P, step):
            src = LINEN_HP[rng.integers(len(LINEN_HP))]
            sy = rng.integers(0, src.shape[0] - S + 1)
            sx = rng.integers(0, src.shape[1] - S + 1)
            p = src[sy:sy + S, sx:sx + S]
            if rng.random() < 0.5:
                p = p[:, ::-1]
            p = cv2.resize(p, (P, P), interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
            acc[y:y + P, x:x + P] += win * p
            w2[y:y + P, x:x + P] += win * win
    d = (acc / np.sqrt(w2))[P:P + h, P:P + w]
    return d * (target_std / d.std())


def hp_std_at_scale(img, scale, region):
    small = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    y0, y1, x0, x1 = [int(v * scale) for v in region]
    return float(highpass(gray(small))[y0:y1, x0:x1].std())


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def light_pool(cx, cy, rx, ry, inner, outer, ry_below=None):
    """Gain map (linear light): 1 inside the pool, DARK_LIN on the linen outside it."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ry = np.where(yy > cy, ry_below or ry, ry)
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return 1 - smoothstep(inner, outer, d)[..., None] * (1 - DARK_LIN)


def disc_mask(circles):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    m = np.zeros((H, W), np.float32)
    for cx, cy, r in circles:
        m = np.maximum(m, np.clip((r + 1.5 - np.hypot(xx - cx, yy - cy)) / 3.0, 0, 1))
    return m[..., None]


# ---------------------------------------------------------------- shots
def feather_tb(h, w, top, bottom):
    """Alpha in source px: ramps up over rows top[0]..top[1], down over bottom[0]..bottom[1]."""
    y = np.arange(h, dtype=np.float32)
    a = smoothstep(top[0], top[1], y) * (1 - smoothstep(bottom[0], bottom[1], y))
    return np.repeat(a[:, None], w, 1)


def soft_rect(h, w, y0, y1, x0, x1, sigma):
    a = np.zeros((h, w), np.float32)
    a[y0:y1, x0:x1] = 1
    return cv2.GaussianBlur(a, (0, 0), sigma)


def full_shot(img, circ, top, bottom):
    """One piece, disc 900 px wide, centred at (540, 960), on linen extended to 9:16."""
    M, s = place(circ, (540, 960), 450)
    h, w = img.shape[:2]
    alpha = feather_tb(h, w, top, bottom)
    # Base colour for the extension: the photo's own top and bottom linen rows, smoothed across x.
    warped = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR)
    # Sample only the linen band above the ribbon (source rows 5..90) and below the stand shadow.
    ty0, ty1 = int(M[1, 2] + s * 5), int(M[1, 2] + s * top[1] * 0.95)
    by0, by1 = int(M[1, 2] + s * bottom[0]), int(M[1, 2] + s * (h - 5))
    tc = cv2.GaussianBlur(warped[ty0:ty1].mean(0, keepdims=True), (0, 0), 40)
    bc = cv2.GaussianBlur(warped[by0:by1].mean(0, keepdims=True), (0, 0), 40)
    top_y, bot_y = ty1, by0
    t = smoothstep(top_y, bot_y, np.arange(H, dtype=np.float32))[:, None, None]
    base = tc * (1 - t) + bc * t
    std = hp_std_at_scale(img, s, (300, 900, 0, 150))
    plate = base + linen_detail(H, W, s, std)[..., None]
    return dict(plate=plate, layers=[(img, M, alpha)], circles=[(540, 960, 450)])


R3, XL, XR = 200, 310, 770


def pair_shot():
    """Both pieces, discs 400 px wide, 60 px apart, ivory left and burgundy right."""
    Mi, si = place(IV_C, (XL, 980), R3)
    Mb, sb = place(BU_C, (XR, 980), R3)
    # Pre-shrink with area filtering so the per-frame warp is a near-1:1 resample.
    iv = cv2.resize(IVORY, None, fx=si, fy=si, interpolation=cv2.INTER_AREA)
    bu = cv2.resize(BURG, None, fx=sb, fy=sb, interpolation=cv2.INTER_AREA)
    pre_i = np.array([[1 / si, 0, 0], [0, 1 / si, 0], [0, 0, 1]], np.float32)
    pre_b = np.array([[1 / sb, 0, 0], [0, 1 / sb, 0], [0, 0, 1]], np.float32)
    Mi2 = (m3(Mi) @ pre_i)[:2]
    Mb2 = (m3(Mb) @ pre_b)[:2]
    # Soft rectangles around each piece (disc, ribbon, stand, contact shadow) + 45 px of linen.
    ai = soft_rect(*IVORY.shape[:2], 113 - 45, 915 + 45, 171 - 45, 888 + 45, 18)
    ab = soft_rect(*BURG.shape[:2], 112 - 45, 1085 + 45, 201 - 45, 1030 + 45, 18)
    ai = cv2.resize(ai, (iv.shape[1], iv.shape[0]), interpolation=cv2.INTER_AREA)
    ab = cv2.resize(ab, (bu.shape[1], bu.shape[0]), interpolation=cv2.INTER_AREA)

    def ring(img, a):
        m = (a > 0.15) & (a < 0.9)
        return img[m].mean(0)
    ci, cb = ring(iv, ai), ring(bu, ab)
    xx = np.arange(W, dtype=np.float32)
    yy = np.arange(H, dtype=np.float32)
    t = smoothstep(XL, XR, xx)[None, :, None]
    # Both stills get lighter towards the bottom (about +6/+8/+11 over a disc's height); keep that.
    grad = np.array([6, 8, 11], np.float32) / (3 * R3)
    dy = np.clip(yy - 965, -300, 300)[:, None, None]
    base = ci * (1 - t) + cb * t + dy * grad
    std = 0.5 * (hp_std_at_scale(IVORY, si, (150, 450, 0, 120)) + hp_std_at_scale(BURG, sb, (150, 450, 0, 150)))
    plate = base + linen_detail(H, W, 0.5 * (si + sb), std)[..., None]
    return dict(plate=plate, layers=[(iv, Mi2, ai), (bu, Mb2, ab)], circles=[(XL, 980, R3), (XR, 980, R3)])


SHOTS = [
    # frames, scene, zoom from/to, zoom anchor, light pool
    dict(f=(0, CUT_1), z=(1.00, 1.03), a=(540, 600), pool=(540, 930, 760, 760, 0.55, 1.6),
         scene=lambda: full_shot(BURG, BU_C, top=(0, 95), bottom=(1110, 1254))),
    dict(f=(CUT_1, CUT_2), z=(1.03, 1.055), a=(540, 600), pool=(540, 930, 760, 760, 0.55, 1.6),
         scene=lambda: full_shot(IVORY, IV_C, top=(0, 85), bottom=(950, 1092))),
    dict(f=(CUT_2, N_FRAMES), z=(1.00, 1.015), a=(540, 965), pool=(540, 965, 900, 330, 0.45, 1.35, 290),
         scene=pair_shot),
]

TYPE = cv2.imread(os.path.join(ROOT, 'build/type.png'), cv2.IMREAD_UNCHANGED)
TYPE_RGB = cv2.cvtColor(TYPE[..., :3], cv2.COLOR_BGR2RGB).astype(np.float32)
TYPE_A = (TYPE[..., 3:4].astype(np.float32) / 255.0)


def render_shot(shot, only=None):
    sc = shot['scene']()
    pool = light_pool(*shot['pool'])
    f0, f1 = shot['f']
    for f in range(f0, f1):
        if only is not None and f not in only:
            continue
        u = (f - f0) / max(1, f1 - f0 - 1)
        z = shot['z'][0] + (shot['z'][1] - shot['z'][0]) * u
        Z = zoom(z, shot['a'])
        frame = cv2.warpAffine(sc['plate'], Z, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        for img, M, a in sc['layers']:
            Mt = (m3(Z) @ m3(M))[:2]
            p = cv2.warpAffine(img, Mt, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
            al = cv2.warpAffine(a, Mt, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)[..., None]
            frame = frame * (1 - al) + p * al
        ax, ay = shot['a']
        circles = [(ax + z * (cx - ax), ay + z * (cy - ay), z * r) for cx, cy, r in sc['circles']]
        stone = disc_mask(circles)
        gain = pool + (1 - pool) * stone          # the stone keeps its exposure
        frame = lin2srgb(srgb2lin(np.clip(frame, 0, 255)) * gain)
        if f >= TITLE_ON:
            frame = TYPE_RGB * TYPE_A + frame * (1 - TYPE_A)
        frame += rng.uniform(-0.5, 0.5, frame.shape).astype(np.float32)   # dither against banding
        yield f, np.clip(np.rint(frame), 0, 255).astype(np.uint8)


def main():
    preview = '--preview' in sys.argv
    keys = {0, 41, CUT_1 - 1, CUT_1, CUT_2 - 1, CUT_2, TITLE_ON, N_FRAMES - 1}
    if preview:
        os.makedirs(os.path.join(ROOT, 'build/preview'), exist_ok=True)
        for shot in SHOTS:
            for f, img in render_shot(shot, keys):
                cv2.imwrite(os.path.join(ROOT, f'build/preview/f{f:03d}.png'), cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        return
    out = os.path.join(ROOT, 'build/video.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
                           '-r', str(FPS), '-i', '-',
                           '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
                           '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-profile:v', 'high',
                           '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
                           '-color_range', 'tv', out], stdin=subprocess.PIPE)
    for shot in SHOTS:
        for f, img in render_shot(shot):
            ff.stdin.write(img.tobytes())
            if f % 30 == 0:
                print('frame', f, flush=True)
    ff.stdin.close()
    sys.exit(ff.wait())


if __name__ == '__main__':
    main()
