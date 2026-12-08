"""From Slab to Space, v2: 9.5 s Instagram Reel, 1080x1920, 30 fps.

The first half is the Canva AI film (assets/footage/canva-v2.mp4, H3 Max, generated from the real slab photos),
played 1.5x faster. The second half is the real client photos, so the finished piece is exactly as it is.

  0.0 - 2.0  macro glide across the raw slab           Canva film 0-3 s at 1.5x
  2.0 - 4.0  the slab hanging from the crane           Canva film 3-5.6 s at 1.3x
  4.0 - 5.5  the client's alcove, warm lamplight       real photo, fast push-in that eases to a stop
  5.5 - 9.5  into the lamp-lit veining                 real photo; from 7.4 s the frame darkens under the lock-up
             PRIME PIECE / One of One. / primepiece.co.nz

The cool daylight of the yard cuts to the warm alcove on the beat at 4.0 s (a 0.25 s dissolve), the film's turn.

Usage (from the reel folder):
  python3 scripts/build.py                 -> build/video-silent.mp4
  python3 scripts/build.py --preview 0 4.1 -> build/preview/t*.jpg
"""
import os, sys, subprocess
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTOS = os.path.join(ROOT, '../slab-to-space-reel/assets/photos')
FPS, W, H, DUR = 30, 1080, 1920, 9.5
SPEED = 1.5
rng = np.random.default_rng(9)

raw = subprocess.run(['ffmpeg', '-v', 'error', '-t', '6.1', '-i', os.path.join(ROOT, 'assets/footage/canva-v2.mp4'),
                      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
AI = np.frombuffer(raw, np.uint8).reshape(-1, 1344, 768, 3)


def load(name):
    return cv2.cvtColor(cv2.imread(os.path.join(PHOTOS, name)), cv2.COLOR_BGR2RGB).astype(np.float32)


IMG = {'alcove': load('interior-wide.jpg'), 'lamp': load('lamp-closeup.webp')}
rgba = cv2.imread(os.path.join(ROOT, 'assets/type/type-brand.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
BRAND = (cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, rgba[..., 3:])


def ease(u):
    u = min(max(u, 0.0), 1.0)
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def ease_out(u):                                  # fast start, long soft landing: reads as a speed ramp
    u = min(max(u, 0.0), 1.0)
    return 1 - (1 - u) ** 4


def ai_time(t):
    # 0-2 s plays the macro (0-3 s) at 1.5x; 2-4 s plays the crane shot from 3.0 to 5.6 s, stopping before the
    # Canva film's own dissolve into its workshop shot
    return t * SPEED if t < 2.0 else 3.0 + (t - 2.0) * 1.3


def ai_frame(t):
    pos = min(ai_time(t) * 24, len(AI) - 1.001)
    i = int(pos); a = pos - i
    src = AI[i].astype(np.float32) * (1 - a) + AI[i + 1].astype(np.float32) * a
    s = H / 1344
    M = np.float32([[s, 0, W / 2 - s * 384], [0, s, 0]])
    f = cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    return cv2.addWeighted(f, 1.3, cv2.GaussianBlur(f, (0, 0), 1.6), -0.3, 0)


# real-photo shots: (start, end, image, (cx, cy, w) from, (cx, cy, w) to). Window width w in source px, 9:16.
# Both crops keep the model plane and the mirror reflection of the photographer out of frame.
PHOTO_SHOTS = [
    (4.0, 5.5, 'alcove', (560, 1140, 480), (600, 1070, 400)),
    (5.5, 9.5, 'lamp', (650, 800, 600), (800, 930, 330)),
]


def photo_frame(shot, t):
    s0, s1, key, a, b = shot
    u = ease_out((t - s0) / (s1 - s0 if key == 'alcove' else 3.2))
    cx, cy, w = [a[i] + (b[i] - a[i]) * u for i in range(3)]
    s = W / w
    M = np.float32([[s, 0, W / 2 - s * cx], [0, s, H / 2 - s * cy]])
    f = cv2.warpAffine(IMG[key], M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    if s > 1.6:
        f = cv2.addWeighted(f, 1.4, cv2.GaussianBlur(f, (0, 0), 2.0), -0.4, 0)
    return f


# grade, shared by every shot: gentle S-curve, lifted warm blacks, saturation -6 %, soft vignette, fine grain
x = np.arange(256, dtype=np.float32) / 255
curve = x + 0.072 * np.sin(2 * np.pi * x) * (1 - x)
LUT = np.stack([0.018 + curve * 0.97, 0.014 + curve * 0.968, 0.010 + curve * 0.96], 1) * 255
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.hypot((xx - W / 2) / (W * 0.62), (yy - H / 2) / (H * 0.62))
VIGNETTE = (1 - 0.24 * np.clip(r - 0.45, 0, 1) ** 1.5 / 0.55 ** 1.5)[..., None]


def grade(f):
    f = np.clip(f, 0, 255)
    lo = np.floor(f).astype(np.int32).clip(0, 254); a = f - lo
    out = np.empty_like(f)
    for c in range(3):
        out[..., c] = LUT[lo[..., c], c] * (1 - a[..., c]) + LUT[lo[..., c] + 1, c] * a[..., c]
    lum = out.mean(2, keepdims=True)
    return (lum + (out - lum) * 0.94) * VIGNETTE


def frame(t):
    if t < 4.0:
        f = ai_frame(t)
        if t >= 3.875:                                        # 0.25 s dissolve into the warm alcove, centred on the beat
            a = ease((t - 3.875) / 0.25)
            f = f * (1 - a) + photo_frame(PHOTO_SHOTS[0], 4.0) * a
    elif t < 5.5:
        f = photo_frame(PHOTO_SHOTS[0], t)
        if t < 4.125:
            a = ease((t - 3.875) / 0.25)
            f = ai_frame(3.99) * (1 - a) + f * a
    else:
        f = photo_frame(PHOTO_SHOTS[1], t)
    f = grade(f)
    if t >= 7.4:                                              # the close: the stone darkens and softens under the lock-up
        d = ease((t - 7.4) / 0.8)
        f = (f * (1 - d * 0.5) + cv2.GaussianBlur(f, (0, 0), 3.0) * d * 0.5) * (1 - 0.62 * d)
    if t >= 7.7:
        a = ease((t - 7.7) / 0.45)
        rgb, al = BRAND
        dy = int(round(12 * (1 - a)))
        if dy:
            rgb, al = np.roll(rgb, dy, 0), np.roll(al, dy, 0)
        f = f * (1 - al * a) + rgb * al * a
    f += cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0, 0), 0.7)[..., None] * 2.6
    return np.clip(f, 0, 255).astype(np.uint8)


if __name__ == '__main__':
    out = os.path.join(ROOT, 'build')
    if '--preview' in sys.argv:
        os.makedirs(os.path.join(out, 'preview'), exist_ok=True)
        for a in sys.argv[sys.argv.index('--preview') + 1:]:
            cv2.imwrite(os.path.join(out, 'preview', f't{float(a):05.2f}.jpg'), cv2.cvtColor(frame(float(a)), cv2.COLOR_RGB2BGR))
        sys.exit()
    os.makedirs(out, exist_ok=True)
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                           '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
                           '-movflags', '+faststart', os.path.join(out, 'video-silent.mp4')], stdin=subprocess.PIPE)
    for i in range(int(round(DUR * FPS))):
        ff.stdin.write(frame(i / FPS).tobytes())
    ff.stdin.close()
    ff.wait()
    print('wrote build/video-silent.mp4')
