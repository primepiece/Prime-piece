"""Christmas in Stone, v3: the hook cut. 10 s, 1080x1920, 30 fps, cut on the beat of a 120 bpm score.

Every shot is one of the five supplied stills (assets/stills), only scaled and moved, never retouched. The 4:5 stills
are set on a larger canvas whose margins continue the photo's own edge (blurred, with matching grain), so the camera
can frame the product low in the 9:16 frame and leave room above it for the captions.

Usage (from the reel folder):
  python3 scripts/build-v3.py                 -> build/v3/video.mp4
  python3 scripts/build-v3.py --preview 0 2.2 -> build/v3/preview/t*.png (frames at those times, in seconds)
"""
import os, sys, subprocess
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS, W, H, DUR = 30, 1080, 1920, 10.0
BASE = W / 1122                       # z = 1: the photo's full width fills the frame width
PAD = dict(t=700, b=420, l=220, r=220)
rng = np.random.default_rng(7)


def load(name):
    return cv2.cvtColor(cv2.imread(os.path.join(ROOT, 'assets/stills', name)), cv2.COLOR_BGR2RGB).astype(np.float32)


def extend(img):
    """Continue the photo past its edges. Right at the edge the photo's own texture is mirrored, so there is no seam;
    over 60 px that fades into a replicate of a softened edge, then over 300 px into a wide blur. Grain measured on
    the photo is added on top."""
    h, w = img.shape[:2]
    border = lambda x: cv2.copyMakeBorder(x, PAD['t'], PAD['b'], PAD['l'], PAD['r'], cv2.BORDER_REPLICATE)
    rep = cv2.copyMakeBorder(img, PAD['t'], PAD['b'], PAD['l'], PAD['r'], cv2.BORDER_REFLECT_101)
    rep_soft = border(cv2.GaussianBlur(img, (0, 0), 14))
    wide = cv2.GaussianBlur(rep_soft, (0, 0), 60)
    yy, xx = np.mgrid[0:rep.shape[0], 0:rep.shape[1]]
    dy = np.maximum(PAD['t'] - yy, yy - (PAD['t'] + h - 1)).clip(0)
    dx = np.maximum(PAD['l'] - xx, xx - (PAD['l'] + w - 1)).clip(0)
    d = np.hypot(dx, dy)
    w1 = np.clip(d / 60.0, 0, 1)[..., None]
    w2 = np.clip(d / 300.0, 0, 1)[..., None]
    edge = img[:40, :, :]
    sd = float((edge - cv2.GaussianBlur(edge, (0, 0), 3)).std())
    grain = cv2.GaussianBlur(rng.standard_normal(rep.shape[:2]).astype(np.float32), (0, 0), 0.8) * sd * 1.6
    return rep * (1 - w1) + (rep_soft * (1 - w2) + wide * w2) * w1 + grain[..., None] * w1


IMG = {k: extend(load(f)) for k, f in [('burgundy', 'burgundy-ribbon-4x5.webp'), ('ivory', 'ivory-ribbon-4x5.webp'),
                                       ('mantel', 'mantel.webp'), ('pair', 'campaign-pair.webp'),
                                       ('end', 'end-card.webp')]}


def ease(u):                                   # cubic ease in-out
    u = min(max(u, 0.0), 1.0)
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def ease_out(u):
    u = min(max(u, 0.0), 1.0)
    return 1 - (1 - u) ** 3


# Shots: (start, end, image, keyframes). A keyframe (t, Px, Py, Qy, z) puts photo point (Px, Py) at frame point
# (540, Qy) at zoom z; the camera interpolates between keyframes with the given easing.
SHOTS = [
    (0.0, 1.0, 'burgundy', [(0.0, 560, 235, 1010, 2.25), (1.0, 560, 235, 1010, 2.45)], ease_out),   # ribbon knot + vein
    (1.0, 2.0, 'ivory',    [(1.0, 600, 260, 1010, 2.45), (2.0, 540, 260, 1010, 2.25)], ease_out),   # ivory knot, drifting
    (2.0, 4.0, 'burgundy', [(2.0, 577, 712, 1060, 1.50), (2.5, 577, 712, 1060, 1.58),              # the whole engraving
                            (3.2, 559, 719, 1090, 0.88), (4.0, 559, 719, 1090, 0.90)], ease),      # ... pulls back to the piece
    (4.0, 5.0, 'ivory',    [(4.0, 553, 727, 1090, 0.93), (5.0, 553, 727, 1090, 0.89)], ease_out),
    (5.0, 7.0, 'mantel',   [(5.0, 553, 724, 1190, 1.12), (7.0, 553, 724, 1190, 1.24)], ease),   # photo fills the frame bottom
    (7.0, 8.0, 'pair',     [(7.0, 561, 701, 960, 1.035), (8.0, 561, 701, 960, 1.0)], ease_out),
    (8.0, 10.0, 'end',     [(8.0, 561, 701, 960, 1.0), (10.0, 561, 701, 960, 1.035)], ease),
]
# Captions (build/v3/type-<id>.png): (id, in, out). The first is on screen from frame 0: it is the hook.
# The engraving close-up (2.0-3.0) has no caption: the stone's own "MERRY CHRISTMAS" is the read, and the payoff line
# lands on the beat once the piece is revealed.
CAPTIONS = [('glass', 0.0, 1.0), ('ceramic', 1.0, 2.0), ('stone', 3.0, 4.0), ('oneofone', 4.0, 5.0), ('every', 5.0, 7.0)]
TYPE = {}
for cid, _, _ in CAPTIONS:
    rgba = cv2.imread(os.path.join(ROOT, f'build/v3/type-{cid}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    TYPE[cid] = (cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, rgba[..., 3:])


def camera(t):
    for s0, s1, key, kf, fn in SHOTS:
        if s0 <= t < s1 or (s1 == DUR and t >= s1):
            for a, b in zip(kf, kf[1:]):
                if t <= b[0] or b is kf[-1]:
                    u = fn((t - a[0]) / (b[0] - a[0]))
                    return key, [a[i] + (b[i] - a[i]) * u for i in range(1, 5)]
    raise ValueError(t)


def render(t, blur_samples=1):
    acc = None
    for k in range(blur_samples):                 # motion blur: average sub-frame positions over half a frame
        tt = t + (k / blur_samples - 0.5) * 0.5 / FPS if blur_samples > 1 else t
        key, (px, py, qy, z) = camera(max(tt, 0))
        s = BASE * z
        cx, cy = px + PAD['l'], py + PAD['t']
        M = np.float32([[s, 0, 540 - s * cx], [0, s, qy - s * cy]])
        img = IMG[key]
        if s < 0.75:                              # shrinking a lot: pre-filter so the downscale doesn't alias
            img = cv2.GaussianBlur(img, (0, 0), 0.45 / s)
        f = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
        acc = f if acc is None else acc + f
    frame = acc / blur_samples
    if z_of(t) > 1.6:                             # light unsharp mask on the close-ups, which are enlarged ~2x
        frame = cv2.addWeighted(frame, 1.35, cv2.GaussianBlur(frame, (0, 0), 1.6), -0.35, 0)
    for cid, t0, t1 in CAPTIONS:
        if t0 <= t < t1:
            a = 1.0 if t0 == 0 else ease_out((t - t0) / 0.07)          # lands on the beat: two frames
            rgb, al = TYPE[cid]
            dy = int(round(14 * (1 - a)))
            if dy:
                rgb, al = np.roll(rgb, dy, 0), np.roll(al, dy, 0)
            frame = frame * (1 - al * a) + rgb * al * a
    frame += rng.standard_normal((H, W, 1)).astype(np.float32) * 1.6      # one fine grain over the whole cut
    return np.clip(frame, 0, 255).astype(np.uint8)


def z_of(t):
    return camera(t)[1][3]


def blur_for(t):                                   # only the fast pull-back needs motion blur
    return 5 if 2.55 <= t <= 3.15 else 1


if __name__ == '__main__':
    out = os.path.join(ROOT, 'build/v3')
    if '--preview' in sys.argv:
        os.makedirs(os.path.join(out, 'preview'), exist_ok=True)
        for a in sys.argv[sys.argv.index('--preview') + 1:]:
            t = float(a)
            cv2.imwrite(os.path.join(out, 'preview', f't{t:05.2f}.png'), cv2.cvtColor(render(t, blur_for(t)), cv2.COLOR_RGB2BGR))
        sys.exit()
    n = int(round(DUR * FPS))
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                           '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
                           '-movflags', '+faststart', os.path.join(out, 'video.mp4')], stdin=subprocess.PIPE)
    for i in range(n):
        t = i / FPS
        ff.stdin.write(render(t, blur_for(t)).tobytes())
        if i % 30 == 0:
            print(f'{t:.1f}s', flush=True)
    ff.stdin.close()
    ff.wait()
    print('wrote build/v3/video.mp4')
