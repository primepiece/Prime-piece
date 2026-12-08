"""From Slab to Space, v4: 12 s Instagram Reel, 1080x1920, 30 fps. v3 with the client's alcove shown before the close-up.

  0.0 -  6.0  exactly v3 (v2's opening and v3's workshop glimpse), rendered by v3's own code
  6.0 -  6.4  the workshop push dissolves, with a warm bloom, into
  6.0 -  7.8  the client's alcove (real photo), wider than v2: the wall washed with lamplight, the glass shelf, the
              mirror, the cabinet and the stone under the lamp; the camera drifts in towards the stone.
              The model plane and the mirror reflection of the photographer stay above the frame; the cabinet
              continues a little below the photo's edge (its own last rows, softened and eased darker)
  7.4 -  7.8  dissolve into
  7.4 - 12.0  v3's close-up: macro on the lamp-lit veining, rising and pulling back in one perspective move
  9.9 - 12.0  v2's closing, unchanged: the stone darkens, then the PRIME PIECE lock-up (from 10.2 s)

Usage (from the reel folder):
  python3 scripts/build.py                   -> build/video-silent.mp4
  python3 scripts/build.py --preview 6.2 7.6 -> build/preview/t*.jpg
"""
import importlib.util, os, subprocess, sys
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('v3', os.path.join(ROOT, '../slab-to-space-v3/scripts/build.py'))
v3 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v3)
v2 = v3.v2

FPS, W, H, DUR = 30, 1080, 1920, 12.0
ease, ease_sine, lerp, view, grade, BRAND = v3.ease, v3.ease_sine, v3.lerp, v3.view, v3.grade, v3.BRAND
END_DARK, END_BRAND = DUR - 2.1, DUR - 1.8
rng = np.random.default_rng(17)

# ---- the alcove, with its bottom edge continued 300 px (mirrored texture at the seam fading into a soft blur)
ALC0 = v2.IMG['alcove']
PADB = 300


def extend_bottom(img, pad):
    """Continue the photo straight down: its own last rows, softened more with distance (the curtain stripes, the
    wall and the shadow under the cabinet all run vertically), easing a little darker, with matching grain."""
    h, w = img.shape[:2]
    near = cv2.copyMakeBorder(cv2.GaussianBlur(img, (0, 0), 2.5), 0, pad, 0, 0, cv2.BORDER_REPLICATE)
    far = cv2.copyMakeBorder(cv2.GaussianBlur(img, (0, 0), 18), 0, pad, 0, 0, cv2.BORDER_REPLICATE)
    d = np.clip(np.arange(h + pad, dtype=np.float32) - (h - 1), 0, None)[:, None, None]
    w1 = np.clip(d / 6, 0, 1)
    w2 = np.clip(d / 140, 0, 1)
    ext = (near * (1 - w2) + far * w2) * (1 - 0.55 * np.clip(d / pad, 0, 1) ** 0.8)
    grain = cv2.GaussianBlur(rng.standard_normal(ext.shape[:2]).astype(np.float32), (0, 0), 0.8)[..., None] * 3.0
    base = cv2.copyMakeBorder(img, 0, pad, 0, 0, cv2.BORDER_REPLICATE)
    return base * (1 - w1) + (ext + grain) * w1


ALC = extend_bottom(ALC0, PADB)
# below the floating cabinet the lamplight falls away into shadow, so the frame's lower edge settles into darkness
_y = np.arange(ALC.shape[0], dtype=np.float32)[:, None, None]
_u = np.clip((_y - 1380) / (ALC.shape[0] - 1380), 0, 1)
ALC *= 1 - 0.8 * (_u * _u * (3 - 2 * _u))
ALC_FROM = (565, 712 + 600 * 16 / 9 / 2, 600)      # top edge at y 712: just below the plane's stand
ALC_TO = (600, 1165, 370)                           # drifting in onto the lamp-lit stone, ready for the dissolve


def alcove(t):
    u = ease_sine((t - 6.0) / 1.8)
    return view(ALC, *lerp(ALC_FROM, ALC_TO, u))


# ---- v3's close-up, starting at 7.4 s instead of 6.0 s (same move, same focus and bloom)
L0 = 7.4


def lamp(t):
    u = ease_sine((t - L0) / (DUR - L0 - 0.3))
    f = view(v3.LAMP, *lerp(v3.LAMP_FROM, v3.LAMP_TO, u))
    focus = 1040 - 80 * u
    depth = np.clip((np.abs(v3.yy - focus) - (300 + 200 * u)) / 650, 0, 1) ** 1.3
    soft = cv2.GaussianBlur(f, (0, 0), 7.0 - 3.0 * u)
    f = f * (1 - depth) + soft * depth
    glow = cv2.GaussianBlur(np.clip(f - 175, 0, None), (0, 0), 28)
    return f + glow * np.float32([0.30, 0.21, 0.13])


def bloom(f, a):
    return f + cv2.GaussianBlur(np.clip(f - 150, 0, None), (0, 0), 40) * np.float32([0.5, 0.36, 0.2]) * np.sin(np.pi * a) * 0.6


def frame(t):
    if t < 6.0:
        return v3.frame(t)                         # v3, untouched
    if t < 6.4:                                    # the workshop push dissolves into the alcove, warm light blooming
        a = ease((t - 6.0) / 0.4)
        f = bloom(v3.workshop(t) * (1 - a) + alcove(t) * a, a)
    elif t < L0:
        f = alcove(t)
    elif t < L0 + 0.4:                             # the alcove dissolves into the macro on the stone
        a = ease((t - L0) / 0.4)
        f = bloom(alcove(t) * (1 - a) + lamp(t) * a, a)
    else:
        f = lamp(t)
    f = grade(f)
    if t >= END_DARK:                              # v2's closing, unchanged
        d = ease((t - END_DARK) / 0.8)
        f = (f * (1 - d * 0.5) + cv2.GaussianBlur(f, (0, 0), 3.0) * d * 0.5) * (1 - 0.62 * d)
    if t >= END_BRAND:
        a = ease((t - END_BRAND) / 0.45)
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
