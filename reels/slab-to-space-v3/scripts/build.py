"""From Slab to Space, v3: 11 s Instagram Reel, 1080x1920, 30 fps. A refinement of v2's second half only.

  0.0 -  4.0  exactly v2 (the Canva film's slab macro and crane shot, sped up), rendered by v2's own code
  3.875-4.125 v2's 0.25 s dissolve, now into the workshop instead of the alcove
  4.0 -  5.0  the real workshop clip: the burgundy piece, a short push-in
  5.0 -  6.5  ... cut on the beat to the banded piece; the camera pushes into its veining and rolls slightly
  6.0 -  6.5  vein-to-vein dissolve, with the lamp's warm light blooming in, into
  6.0 - 11.0  the lamp-lit stone (real photo): starting in macro on the veining with shallow focus, the camera
              rises and pulls back in one continuous arc (a true perspective move over the stone's plane, with
              the focus fall-off easing), the stone filling the frame and the lamp's base only a glow in the corner
  8.9 - 11.0  v2's closing, unchanged: the stone darkens and softens, then the PRIME PIECE lock-up (from 9.2 s)

Usage (from the reel folder):
  python3 scripts/build.py                 -> build/video-silent.mp4
  python3 scripts/build.py --preview 4 6.2 -> build/preview/t*.jpg
"""
import importlib.util, os, subprocess, sys
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('v2', os.path.join(ROOT, '../slab-to-space-v2/scripts/build.py'))
v2 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v2)

FPS, W, H, DUR = 30, 1080, 1920, 11.0
ease, ease_out, grade, BRAND = v2.ease, v2.ease_out, v2.grade, v2.BRAND
END_DARK, END_BRAND = DUR - 2.1, DUR - 1.8        # v2's closing timings (7.4 and 7.7 of 9.5 s), kept relative to the end
rng = np.random.default_rng(13)

raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(ROOT, '../slab-to-space-reel/assets/footage/workshop-two-pieces.mp4'),
                      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
CLIP = np.frombuffer(raw, np.uint8).reshape(-1, 910, 512, 3)
LAMP = v2.IMG['lamp']


def ease_in(u):
    u = min(max(u, 0.0), 1.0)
    return u ** 2.2


def ease_sine(u):
    u = min(max(u, 0.0), 1.0)
    return 0.5 - 0.5 * np.cos(np.pi * u)


def lerp(a, b, u):
    return [x + (y - x) * u for x, y in zip(a, b)]


def view(src, cx, cy, w, roll=0.0, tilt=0.0, shear=0.0):
    """Frame a 9:16 window of source width w centred on (cx, cy), rolled by `roll` degrees. `tilt` widens the window's
    top edge (the camera pitching to look further along a surface) and `shear` slides the top edge sideways (an orbit):
    on a flat stone surface this perspective warp is exactly what a real camera move would see."""
    h = w * H / W
    c, s = np.cos(np.radians(roll)), np.sin(np.radians(roll))
    def pt(x, y):
        return [cx + x * c - y * s, cy + x * s + y * c]
    top = w / 2 * (1 + tilt)
    quad = np.float32([pt(-top + shear * w, -h / 2), pt(top + shear * w, -h / 2), pt(w / 2, h / 2), pt(-w / 2, h / 2)])
    M = cv2.getPerspectiveTransform(quad, np.float32([[0, 0], [W, 0], [W, H], [0, H]]))
    scale = W / w
    if scale < 0.8:
        src = cv2.GaussianBlur(src, (0, 0), 0.42 / scale)
    f = cv2.warpPerspective(src, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    if scale > 1.6:
        f = cv2.addWeighted(f, 1.4, cv2.GaussianBlur(f, (0, 0), 2.0), -0.4, 0)
    return f


def clip_at(sec):
    pos = min(sec * 30, len(CLIP) - 1.001)
    i = int(pos); a = pos - i
    return CLIP[i].astype(np.float32) * (1 - a) + CLIP[i + 1].astype(np.float32) * a


# ---- the workshop glimpse (real footage)
def workshop(t):
    if t < 5.0:                                    # the burgundy piece: settling push-in after the dissolve
        u = ease_out((t - 3.875) / 1.125)
        return view(clip_at(0.30 + (t - 4.0)), *lerp((256, 392, 440), (256, 380, 396), u))
    # the banded piece, cut on the beat: follows the piece as the handheld camera settles, then pushes into the
    # bands with a slight roll, accelerating into the vein-to-vein dissolve
    u = (t - 5.0) / 1.5
    cx = 205 + 70 * ease_sine(min(u / 0.6, 1))
    cy, w = lerp((385, 408), (405, 290), ease_in(u))
    return view(clip_at(3.50 + (t - 5.0)), cx, cy, w, roll=-7 * ease_in(u))


# ---- the lamp-lit stone (real photo): one continuous move from a macro on the veining to the whole lit surface
LAMP_FROM = (845, 985, 270, 9.0, 0.22, 0.07)       # cx, cy, w, roll, tilt, shear
LAMP_TO = (770, 948, 420, 0.0, 0.0, 0.0)      # ends with the stone filling the frame, the lamp's base a glow in the corner
yy = np.arange(H, dtype=np.float32)[:, None, None]


def lamp(t):
    u = ease_sine((t - 6.0) / (DUR - 6.0 - 0.3))
    f = view(LAMP, *lerp(LAMP_FROM, LAMP_TO, u))
    # shallow focus: sharp across the stone, falling off towards the lamp at the top and the cabinet edge below;
    # the fall-off is strongest in the macro and eases as the camera pulls back
    focus = 1040 - 80 * u
    depth = np.clip((np.abs(yy - focus) - (300 + 200 * u)) / 650, 0, 1) ** 1.3
    soft = cv2.GaussianBlur(f, (0, 0), 7.0 - 3.0 * u)
    f = f * (1 - depth) + soft * depth
    # the lamplight blooms softly off the polished surface
    glow = cv2.GaussianBlur(np.clip(f - 175, 0, None), (0, 0), 28)
    return f + glow * np.float32([0.30, 0.21, 0.13])


def frame(t):
    if t < 3.875:
        return v2.frame(t)                         # v2, untouched
    if t < 4.125:                                  # v2's dissolve, now into the workshop
        a = ease((t - 3.875) / 0.25)
        f = v2.ai_frame(min(t, 3.99)) * (1 - a) + workshop(max(t, 4.0)) * a
    elif t < 6.0:
        f = workshop(t)
    elif t < 6.5:                                  # vein to vein: the banded piece dissolves into the lamp-lit stone
        a = ease((t - 6.0) / 0.5)
        f = workshop(t) * (1 - a) + lamp(t) * a
        f += cv2.GaussianBlur(np.clip(f - 150, 0, None), (0, 0), 40) * np.float32([0.5, 0.36, 0.2]) * np.sin(np.pi * a) * 0.6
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
