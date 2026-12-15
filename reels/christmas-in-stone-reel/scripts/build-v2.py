"""Christmas in Stone, v2: builds the frames and encodes the video track.

Usage (from the reel folder, after render-type-v2.mjs):
  python3 scripts/build-v2.py --preview [frame ...]   # key frames to build/v2/preview/
  python3 scripts/build-v2.py                         # build/v2/video.mp4 (no audio)

One scene holds both pieces side by side on one linen surface under one light. A virtual camera
frames the burgundy piece, cuts to the ivory piece, then pulls back to reveal both. So lighting,
scale and grade match in every shot. The product photos are only scaled (one resample per frame,
from a mip level that's never smaller than needed). The lighting grade is masked off the stone.
"""
import os, sys, subprocess
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'build/v2')
W, H, FPS = 1080, 1920, 30
DUR = 10.5
N_FRAMES = int(DUR * FPS)                 # 315
T_CUT, T_REVEAL, T_HOLD = 2.5, 5.0, 6.5   # bar lines of the 3/4 score at 72 bpm fall on 2.5 / 5.0 / 7.5
rng = np.random.default_rng(5)

# ---------------------------------------------------------------- sources
def load(name):
    img = cv2.cvtColor(cv2.imread(os.path.join(ROOT, 'assets/stills', name)), cv2.COLOR_BGR2RGB).astype(np.float32)
    # Very light unsharp mask to offset the resampling softness; no change to colour or geometry.
    return np.clip(img + 0.2 * (img - cv2.GaussianBlur(img, (0, 0), 1.0)), 0, 255)


IVORY, BURG = load('ivory-ribbon.webp'), load('burgundy-ribbon.webp')
IV_C, BU_C = (529.5, 537.5, 358.2), (615.5, 650.5, 414.1)    # disc centre and radius in source px (Hough fit)
R_SCENE, X_SEP = 450.0, 506.0         # both discs are 900 px wide in the scene, centres at x = -506 / +506
S_IV, S_BU = R_SCENE / IV_C[2], R_SCENE / BU_C[2]
PIECES = [  # source image, source->scene affine (2x3), scene centre
    dict(img=IVORY, s=S_IV, M=np.array([[S_IV, 0, -X_SEP - S_IV * IV_C[0]], [0, S_IV, -S_IV * IV_C[1]]], np.float32), c=(-X_SEP, 0.0)),
    dict(img=BURG, s=S_BU, M=np.array([[S_BU, 0, X_SEP - S_BU * BU_C[0]], [0, S_BU, -S_BU * BU_C[1]]], np.float32), c=(X_SEP, 0.0)),
]
# Plate (synthesised linen) covers scene x -1200..1200, y -1750..2150 at 1 px per scene px.
PX0, PY0, PW, PH = -1200, -1750, 2400, 3900


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def srgb2lin(x):
    x = x / 255.0
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def lin2srgb(x):
    x = np.clip(x, 0, 1)
    return 255.0 * np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def m3(m):
    return np.vstack([m, [0, 0, 1]]).astype(np.float64)


# ---------------------------------------------------------------- alpha masks (source px)
def piece_alpha(p, top, bottom, side, seam_sign):
    """Full photo, feathered at its outer edges; the two photos cross-fade over the linen between the discs."""
    img, M = p['img'], p['M']
    h, w = img.shape[:2]
    y = np.arange(h, dtype=np.float32)[:, None]
    x = np.arange(w, dtype=np.float32)[None, :]
    a = smoothstep(top[0], top[1], y) * (1 - smoothstep(bottom[0], bottom[1], y))
    a = a * (smoothstep(0, side, x) * (1 - smoothstep(w - side, w, x)))
    xs = M[0, 0] * x + M[0, 2]                       # scene x of each source column
    seam = smoothstep(-40, 40, xs)
    return (a * (seam if seam_sign > 0 else 1 - seam)).astype(np.float32)


PIECES[0]['alpha'] = piece_alpha(PIECES[0], top=(0, 80), bottom=(960, 1092), side=60, seam_sign=-1)
PIECES[1]['alpha'] = piece_alpha(PIECES[1], top=(0, 85), bottom=(1120, 1254), side=60, seam_sign=+1)


def linen_mask(img, circ, boxes):
    """1 where the source shows only linen (used to estimate the linen's low-frequency tone)."""
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    m = (np.hypot(xx - circ[0], yy - circ[1]) > circ[2] + 25).astype(np.float32)
    for x0, y0, x1, y1 in boxes:
        m[y0:y1, x0:x1] = 0
    m[:3], m[-3:], m[:, :3], m[:, -3:] = 0, 0, 0, 0
    return m


PIECES[0]['linen'] = linen_mask(IVORY, IV_C, [(400, 90, 715, 300), (350, 850, 720, 945)])
PIECES[1]['linen'] = linen_mask(BURG, BU_C, [(430, 95, 835, 345), (380, 1020, 920, 1115)])


# ---------------------------------------------------------------- plate
def pushpull(num, den, levels=9):
    """Fills a sparse weighted field everywhere (num = value * weight)."""
    pyr = [(num, den)]
    for _ in range(levels):
        n, d = pyr[-1]
        pyr.append((cv2.pyrDown(n), cv2.pyrDown(d)))
    n, d = pyr[-1]
    mean = num.reshape(-1, 3).sum(0) / max(float(den.sum()), 1e-6)
    c = np.clip(d / 0.05, 0, 1)[..., None]           # cells no sample reaches take the overall linen tone
    est = c * n / np.maximum(d, 1e-6)[..., None] + (1 - c) * mean
    for n, d in reversed(pyr[:-1]):
        up = cv2.resize(est, (n.shape[1], n.shape[0]), interpolation=cv2.INTER_LINEAR)
        c = np.clip(d / 0.5, 0, 1)[..., None]
        est = c * n / np.maximum(d, 1e-6)[..., None] + (1 - c) * up
    return est


def highpass(g, sigma=6):
    return g - cv2.GaussianBlur(g, (0, 0), sigma)


def gray(img):
    return img @ np.array([0.299, 0.587, 0.114], np.float32)


def linen_detail(h, w, sources, scale, target_std, S=150):
    P = max(16, int(round(S * scale)))
    step = int(P * 0.55)
    win = np.outer(np.hanning(P + 2)[1:-1], np.hanning(P + 2)[1:-1]).astype(np.float32)
    acc = np.zeros((h + 2 * P, w + 2 * P), np.float32)
    w2 = np.full_like(acc, 1e-6)
    for y in range(0, h + P, step):
        for x in range(0, w + P, step):
            src = sources[rng.integers(len(sources))]
            sy, sx = rng.integers(0, src.shape[0] - S + 1), rng.integers(0, src.shape[1] - S + 1)
            p = src[sy:sy + S, sx:sx + S]
            if rng.random() < 0.5:
                p = p[:, ::-1]
            p = cv2.resize(p, (P, P), interpolation=cv2.INTER_CUBIC)
            acc[y:y + P, x:x + P] += win * p
            w2[y:y + P, x:x + P] += win * win
    d = (acc / np.sqrt(w2))[P:P + h, P:P + w]
    return d * (target_std / d.std())


def build_plate():
    T = np.array([[1, 0, -PX0], [0, 1, -PY0]], np.float64)          # scene -> plate px
    num = np.zeros((PH, PW, 3), np.float32)
    den = np.zeros((PH, PW), np.float32)
    for p in PIECES:
        M = (m3(T) @ m3(p['M']))[:2]
        m = cv2.warpAffine(p['linen'], M, (PW, PH), flags=cv2.INTER_LINEAR)
        num += cv2.warpAffine(p['img'] * p['linen'][..., None], M, (PW, PH), flags=cv2.INTER_LINEAR)
        den += m
    base = cv2.GaussianBlur(pushpull(num, den), (0, 0), 30)
    # Side strips of pure linen. A wide band (sigma 16) keeps the fabric's mid-scale mottle as well as the weave,
    # so the synthesised linen has the same character as the photographed linen next to it.
    regions = [(BURG, (0, 1254, 0, 180)), (BURG, (0, 1254, 1060, 1254)),
               (IVORY, (0, 1092, 0, 160)), (IVORY, (0, 1092, 905, 1092))]
    sources = [highpass(gray(img), 16)[y0:y1, x0:x1] for img, (y0, y1, x0, x1) in regions]
    scale = 0.5 * (S_IV + S_BU)
    big = cv2.resize(BURG, None, fx=S_BU, fy=S_BU, interpolation=cv2.INTER_CUBIC)
    std = float(highpass(gray(big), 16 * S_BU)[300:1000, 0:150].std())
    return base + linen_detail(PH, PW, sources, scale, std)[..., None]


def pyramid(img, levels=(1.0, 0.8, 0.64, 0.512, 0.41)):
    return [(L, img if L == 1.0 else cv2.resize(img, None, fx=L, fy=L, interpolation=cv2.INTER_AREA)) for L in levels]


def pick(pyr, need):
    """Smallest mip level that is still at least the needed scale."""
    best = pyr[0]
    for L, im in pyr:
        if L >= need:
            best = (L, im)
    return best


# ---------------------------------------------------------------- camera
# Mapping: out = O + z * scene.  Phases are described by where a piece's centre sits on screen.
def hermite(p0, p1, m0, m1, T, u):
    h00, h10, h01, h11 = 2 * u**3 - 3 * u**2 + 1, u**3 - 2 * u**2 + u, -2 * u**3 + 3 * u**2, u**3 - u**2
    return h00 * p0 + h10 * T * m0 + h01 * p1 + h11 * T * m1


Z_PUSH = 1.06
F1 = np.array([X_SEP - 70.0, -150.0])          # push-in target: the ribbon knot, copper vein and top of the lettering
F1_OUT = np.array([470.0, 810.0])
BU_END = F1_OUT + Z_PUSH * (np.array([X_SEP, 0.0]) - F1)     # burgundy centre on screen at the end of shot 1
I_SHOT2_END = np.array([540.0, 950.0])
Z_WIDE = 470.0 / 900.0                           # discs 470 px wide in the closing composition
PAIR_OUT = np.array([540.0, 860.0])              # where the midpoint between the discs sits on screen
HOLD_PUSH = 0.015
IV = np.array([-X_SEP, 0.0])


def camera(t):
    if t < T_CUT:                                   # shot 1: slow push-in on the burgundy piece
        u = t / T_CUT
        z = np.exp(np.log(Z_PUSH) * u)
        return F1_OUT - z * F1, z
    if t < T_REVEAL:                                # shot 2: the opposite move, a slow pull-back on the ivory piece
        u = (t - T_CUT) / (T_REVEAL - T_CUT)
        z = np.exp(np.log(Z_PUSH) * (1 - u))
        i = BU_END + (I_SHOT2_END - BU_END) * u
        return i - z * IV, z
    hold_dz = Z_WIDE * HOLD_PUSH / (DUR - T_HOLD)
    if t < T_HOLD:                                  # reveal: one eased pull-back that brings the burgundy piece in
        T = T_HOLD - T_REVEAL
        u = (t - T_REVEAL) / T
        lz0, lz1 = 0.0, np.log(Z_WIDE)
        m0 = -np.log(Z_PUSH) / (T_REVEAL - T_CUT)
        m1 = hold_dz / Z_WIDE
        z = np.exp(hermite(lz0, lz1, m0, m1, T, u))
        i_wide = PAIR_OUT + Z_WIDE * IV
        v0 = (I_SHOT2_END - BU_END) / (T_REVEAL - T_CUT)
        v1 = hold_dz * IV
        i = np.array([hermite(I_SHOT2_END[k], i_wide[k], v0[k], v1[k], T, u) for k in range(2)])
        return i - z * IV, z
    z = Z_WIDE + hold_dz * (t - T_HOLD)             # hold: an almost imperceptible push on the pair
    return PAIR_OUT.copy(), z


# ---------------------------------------------------------------- light and type
LIGHT_C, LIGHT_R = np.array([-150.0, -120.0]), np.array([1500.0, 1100.0])
LIGHT_IN, LIGHT_OUT = 0.55, 1.7
DARK = np.array([0.46, 0.44, 0.40], np.float32)   # linear gain at the edges; warmer than neutral
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def light_gain(O, z):
    sx, sy = (XX - O[0]) / z, (YY - O[1]) / z
    d = np.sqrt(((sx - LIGHT_C[0]) / LIGHT_R[0]) ** 2 + ((sy - LIGHT_C[1]) / LIGHT_R[1]) ** 2)
    return 1 - smoothstep(LIGHT_IN, LIGHT_OUT, d)[..., None] * (1 - DARK)


def stone_mask(O, z):
    m = np.zeros((H, W), np.float32)
    for p in PIECES:
        cx, cy = O[0] + z * p['c'][0], O[1] + z * p['c'][1]
        m = np.maximum(m, np.clip((z * R_SCENE + 1.5 - np.hypot(XX - cx, YY - cy)) / 3.0, 0, 1))
    return m[..., None]


TYPE = []   # (rgb, alpha, fade start, fade end)
for name, a, b in [('brand', 6.5, 7.2), ('headline', 6.7, 7.5), ('italic', 7.5, 8.2), ('available', 8.1, 8.8), ('url', 8.25, 8.95)]:
    im = cv2.imread(os.path.join(OUT, f'type-{name}.png'), cv2.IMREAD_UNCHANGED)
    TYPE.append((cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2RGB).astype(np.float32), im[..., 3:4].astype(np.float32) / 255, a, b))


def fade(t, a, b):
    u = np.clip((t - a) / (b - a), 0, 1)
    return 0.5 - 0.5 * np.cos(np.pi * u)


# ---------------------------------------------------------------- render
def render_at(t, plate_pyr, piece_pyrs):
    O, z = camera(t)
    L, pl = pick(plate_pyr, z)
    Mp = np.array([[z / L, 0, O[0] + z * PX0], [0, z / L, O[1] + z * PY0]], np.float32)
    frame = cv2.warpAffine(pl, Mp, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    num = np.zeros_like(frame)
    asum = np.zeros((H, W, 1), np.float32)
    for p, (ipyr, apyr) in zip(PIECES, piece_pyrs):
        need = p['s'] * z
        L, im = pick(ipyr, need)
        _, al = pick(apyr, need)
        Mo = np.array([[z, 0, O[0]], [0, z, O[1]]], np.float64)
        Mt = (m3(Mo) @ m3(p['M']) @ np.diag([1 / L, 1 / L, 1]))[:2]
        num += cv2.warpAffine(im, Mt, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE) * \
            (a := cv2.warpAffine(al, Mt, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)[..., None])
        asum += a
    A = np.clip(asum, 0, 1)
    frame = frame * (1 - A) + num / np.maximum(asum, 1e-6) * A
    stone = stone_mask(O, z)
    gain = light_gain(O, z)
    gain = gain + (1 - gain) * stone
    return lin2srgb(srgb2lin(np.clip(frame, 0, 255)) * gain)


def render_frame(f, plate_pyr, piece_pyrs):
    t = f / FPS
    if T_REVEAL <= t < T_HOLD:      # motion blur for the reveal: 4 sub-frames over a 135-degree shutter
        subs = [t + (k - 1.5) / 4 * 0.375 / FPS for k in range(4)]
        frame = sum(render_at(min(max(s, T_REVEAL), T_HOLD - 1e-6), plate_pyr, piece_pyrs) for s in subs) / 4
    else:
        frame = render_at(t, plate_pyr, piece_pyrs)
    for rgb, a, t0, t1 in TYPE:
        k = fade(t, t0, t1)
        if k > 0:
            frame = rgb * (a * k) + frame * (1 - a * k)
    frame += rng.uniform(-0.5, 0.5, frame.shape).astype(np.float32)     # dither against banding
    return np.clip(np.rint(frame), 0, 255).astype(np.uint8)


def main():
    args = sys.argv[1:]
    plate_pyr = pyramid(build_plate().astype(np.float32), (1.0, 0.8, 0.64, 0.512))
    piece_pyrs = [(pyramid(p['img']), pyramid(p['alpha'])) for p in PIECES]
    if '--preview' in args:
        frames = [int(a) for a in args if a.isdigit()] or [0, 37, 74, 75, 112, 149, 150, 165, 172, 180, 194, 195, 225, 314]
        os.makedirs(os.path.join(OUT, 'preview'), exist_ok=True)
        for f in frames:
            cv2.imwrite(os.path.join(OUT, f'preview/f{f:03d}.png'), cv2.cvtColor(render_frame(f, plate_pyr, piece_pyrs), cv2.COLOR_RGB2BGR))
        return
    out = os.path.join(OUT, 'video.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
                           '-r', str(FPS), '-i', '-',
                           '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
                           '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-profile:v', 'high', '-tune', 'film',
                           '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
                           '-color_range', 'tv', out], stdin=subprocess.PIPE)
    for f in range(N_FRAMES):
        ff.stdin.write(render_frame(f, plate_pyr, piece_pyrs).tobytes())
        if f % 30 == 0:
            print('frame', f, flush=True)
    ff.stdin.close()
    sys.exit(ff.wait())


if __name__ == '__main__':
    main()
