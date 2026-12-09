"""Prime Piece, 2026 recap reel: 12 s, 1080x1920, 30 fps, cut to a 120 bpm score (one beat = 0.5 s).

  0.0 - 1.0   hook                 the pink-veined boards slide past under "2026 / A YEAR IN STONE"
  1.0 - 3.5   Made by hand.        Calacatta Viola offcut, the grinder, the build, the board racks, the PRIME PIECE wall
  3.5 - 6.0   Made to gather.      the platter in five stones, a stone a quarter-beat; the Christmas boards
  6.0 - 8.5   Made for your space. the market table, Simone Anderson, the side tables, Clinic 1 in Karaka
  8.5 - 10.0  the moment           the Christmas table at natural speed: "Thank you for 2026."
  10.0 - 12.0 the close            the same darken and Prime Piece lock-up as the other reels, fade to black

Every cut lands on a beat or a half-beat. Footage is the user's own (assets/footage/), cropped so that text burnt
into the source clips stays out of frame. Shared grade: gentle S-curve, warm lifted blacks, saturation -6 %,
soft vignette, fine grain.

Usage (from the reel folder):
  NODE_PATH=$(npm root -g) node scripts/render-type.mjs   -> build/type-*.png
  python3 scripts/audio.py                                -> build/score.wav
  python3 scripts/build.py                                -> renders/prime-piece-2026-recap.mp4
  python3 scripts/build.py --preview 0.5 1.25 ...         -> build/preview/t*.jpg
"""
import os, sys, subprocess
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOOT = os.path.join(ROOT, 'assets/footage')
FPS, W, H, DUR = 30, 1080, 1920, 12.0
rng = np.random.default_rng(26)

# (out start, out end, clip, source in, source out, zoom, anchor x, anchor y, push)
#  zoom > 1 crops in; anchor 0..1 says where the crop window sits; push is the extra zoom across the shot.
SHOTS = [
    (0.00, 1.00, 'c03-IMG_1745.mov',          0.90, 1.90, 1.00, 0.5, 0.5, 0.05),   # hook
    (1.00, 1.50, 'c09-reveal.mov',            2.00, 2.75, 1.30, 0.5, 0.85, 0.03),  # the offcut
    (1.50, 2.00, 'c09-reveal.mov',            4.00, 5.00, 1.30, 0.5, 0.85, 0.03),  # the grinder
    (2.00, 2.50, 'c09-reveal.mov',            5.60, 6.60, 1.30, 0.5, 0.85, 0.03),  # the build
    (2.50, 3.00, 'c01-prime-piece-enhanced.mov', 0.00, 1.50, 1.00, 0.5, 0.5, 0.03),  # the racks
    (3.00, 3.50, 'c02-IMG_1764.mov',          4.00, 5.00, 1.00, 0.5, 0.5, 0.03),   # the PRIME PIECE wall
    (3.50, 3.75, 'c05-smooth-final.mov',      0.50, 0.75, 1.00, 0.5, 0.5, 0.0),    # platter: white
    (3.75, 4.00, 'c05-smooth-final.mov',      1.70, 1.95, 1.00, 0.5, 0.5, 0.0),    # onyx
    (4.00, 4.25, 'c05-smooth-final.mov',      2.70, 2.95, 1.00, 0.5, 0.5, 0.0),    # red
    (4.25, 4.50, 'c05-smooth-final.mov',      3.90, 4.15, 1.00, 0.5, 0.5, 0.0),    # teal
    (4.50, 5.00, 'c05-smooth-final.mov',      5.00, 5.50, 1.00, 0.5, 0.5, 0.02),   # black and gold
    (5.00, 5.50, 'c10-B318E337.mp4',          2.00, 3.00, 1.25, 0.5, 1.0, 0.03),   # deep red board
    (5.50, 6.00, 'c10-B318E337.mp4',          4.60, 5.60, 1.25, 0.5, 1.0, 0.03),   # green board
    (6.00, 6.50, 'c04-IMG_1712.mov',          0.30, 1.30, 1.00, 0.5, 0.5, 0.03),   # the market table
    (6.50, 7.00, 'c06-copy-7C7996A8.mov',     1.00, 1.50, 1.95, 0.5, 0.0, 0.02),   # Simone Anderson
    (7.00, 7.50, 'c04-IMG_1712.mov',          2.00, 3.00, 1.00, 0.5, 0.5, 0.03),   # the side tables
    (7.50, 8.50, 'c09-reveal.mov',           12.00, 13.50, 1.45, 0.5, 0.0, 0.03),  # Clinic 1, Karaka
    (8.50, 12.00, 'c10-B318E337.mp4',         9.60, 12.40, 1.25, 0.5, 1.0, 0.08),  # the Christmas table, and the close
]
# the last shot plays at natural speed to 10.0 s, then eases to a stop under the lock-up
SLOW_FROM = 10.0

# type: (id, in, out); a fade of FADE at each end (the hook cuts out hard on the hit at 1.0)
TYPE_TIMES = [('hook', 0.12, 1.0), ('hand', 1.08, 3.42), ('gather', 3.58, 5.92), ('space', 6.08, 8.42),
              ('thanks', 8.75, 10.05)]
FADE, OPACITY = 0.3, 0.94
END_DARK, END_BRAND, END_FADE = 9.8, 10.0, 0.45


def ease(u):
    u = min(max(u, 0.0), 1.0)
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def load_type(name):
    rgba = cv2.imread(os.path.join(ROOT, name), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    al = rgba[..., 3:]
    # a faint, wide shade under the words only, so they hold on bright stone without a visible box
    shade = 1 - 0.42 * np.clip(cv2.GaussianBlur(al[..., 0], (0, 0), 34) * 4.0, 0, 1)[..., None]
    return cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, al, shade


TYPE = {i: load_type(f'build/type-{i}.png') for i, _, _ in TYPE_TIMES}
BRAND = load_type('assets/type/type-brand.png')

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


_cache = {}


def source(clip, t0, t1):
    """Frames of clip between t0 and t1 at its own rate, upright, cover-scaled to 1080x1920 (float32)."""
    key = (clip, t0, t1)
    if key not in _cache:
        path = os.path.join(FOOT, clip)
        fps = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate',
                              '-of', 'csv=p=0', path], capture_output=True, text=True, check=True).stdout.strip()
        n, d = map(float, fps.split(',')[0].split('/'))
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{t0:.3f}', '-i', path, '-t', f'{t1 - t0 + 0.1:.3f}',
                              '-vf', f'scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}',
                              '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
        _cache[key] = (np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3), n / d)
    return _cache[key]


def shot_frame(shot, t):
    s0, s1, clip, a, b, zoom, ax, ay, push = shot
    frames, fps = source(clip, a, b)
    if s1 == DUR:                                            # the last shot: natural speed, then easing to a stop
        tl = min(t, SLOW_FROM) - s0 + max(0.0, t - SLOW_FROM) * 0.35
        u = (t - s0) / (s1 - s0)
    else:
        tl = (t - s0) * (b - a) / (s1 - s0)
        u = (t - s0) / (s1 - s0)
    pos = min(tl * fps, len(frames) - 1.001)
    i = int(pos); w = pos - i
    f = frames[i].astype(np.float32) * (1 - w) + frames[i + 1].astype(np.float32) * w
    z = zoom * (1 + push * u)
    # crop window of size W/z x H/z placed by the anchor, scaled back up to the frame
    cx = W / 2 + (ax - 0.5) * (W - W / z)
    cy = H / 2 + (ay - 0.5) * (H - H / z)
    M = np.float32([[z, 0, W / 2 - z * cx], [0, z, H / 2 - z * cy]])
    f = cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    if z > 1.15:                                             # crisp up the bigger crops a little
        f = cv2.addWeighted(f, 1.35, cv2.GaussianBlur(f, (0, 0), 1.4), -0.35, 0)
    return f


def overlay(f, tp, a):
    rgb, al, shade = tp
    f = f * (1 - (1 - shade) * a)
    return f * (1 - al * a * OPACITY) + rgb * al * a * OPACITY


def frame(t):
    shot = next(s for s in SHOTS if s[0] <= t < s[1])
    f = grade(shot_frame(shot, t))
    if t < 1.0:                                              # the hook: the boards sit back under the year
        f *= 1 - 0.38 * ease(t / 0.35)
    if t >= END_DARK:                                        # the close: darken and soften under the lock-up
        d = ease((t - END_DARK) / 0.8)
        f = (f * (1 - d * 0.5) + cv2.GaussianBlur(f, (0, 0), 3.0) * d * 0.5) * (1 - 0.66 * d)
    if t >= DUR - END_FADE:
        f *= 1 - ease((t - (DUR - END_FADE)) / END_FADE)
    for tid, t0, t1 in TYPE_TIMES:
        if t0 <= t < t1:
            a = ease((t - t0) / FADE)
            if tid != 'hook':
                a *= 1 - ease((t - (t1 - FADE)) / FADE)
            if tid == 'hook':                                # the year settles: a slow 3 % scale-down as it fades in
                rgb, al, shade = TYPE[tid]
                s = 1.03 - 0.03 * ease((t - t0) / 0.8)
                M = np.float32([[s, 0, W / 2 * (1 - s)], [0, s, H / 2 * (1 - s)]])
                warp = lambda x, bv=0.0: cv2.warpAffine(x, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=bv)
                tp = (warp(rgb), warp(al[..., 0])[..., None], warp(shade[..., 0], 1.0)[..., None])
                f = overlay(f, tp, a)
            else:
                f = overlay(f, TYPE[tid], a)
    if t >= END_BRAND:
        a = ease((t - END_BRAND) / 0.45)
        rgb, al, _ = BRAND
        dy = int(round(12 * (1 - a)))
        if dy:
            rgb, al = np.roll(rgb, dy, 0), np.roll(al, dy, 0)
        f = f * (1 - al * a) + rgb * al * a
    f += cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0, 0), 0.7)[..., None] * 2.4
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
        for key in [key for key in _cache if not any(sh[2] == key[0] and sh[3] == key[1] and sh[1] > k / FPS for sh in SHOTS)]:
            del _cache[key]                                  # free the source frames of shots already done
    ff.stdin.close(); ff.wait()
    score = os.path.join(ROOT, 'build/score.wav')
    out = os.path.join(ROOT, 'renders/prime-piece-2026-recap.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', score, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
                    '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], check=True)
    print('wrote', out)
