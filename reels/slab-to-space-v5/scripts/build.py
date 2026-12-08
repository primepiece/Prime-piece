"""From Slab to Space, v5: v4 exactly (picture, timing, transitions, closing lock-up and score) plus three subtitles.

Every frame is rendered by v4's own code; the only change is the subtitle laid over it. Each one fades in and out
over 0.5 s, sits in the same place (one line, baseline 330 px, in the upper band below Instagram's top bar) and is
fully gone before the next dissolve, so no subtitle crosses a transition.

  0.30 - 3.60  It started with a slab.          over the slab macro and the crane shot
  4.30 - 5.85  One slab. Two unique pieces.     over the two pieces in the workshop
  6.45 - 9.50  Crafted for your space.          over the alcove and into the close-up, gone before the closing darkens (9.9 s)

Usage (from the reel folder):
  NODE_PATH=$(npm root -g) node scripts/render-type.mjs   -> build/sub-*.png
  python3 scripts/build.py                                -> build/video-silent.mp4
  python3 scripts/build.py --preview 1 5 8                -> build/preview/t*.jpg
"""
import importlib.util, os, subprocess, sys
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('v4', os.path.join(ROOT, '../slab-to-space-v4/scripts/build.py'))
v4 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4)
FPS, W, H, DUR = v4.FPS, v4.W, v4.H, v4.DUR

SUBS = [('slab', 0.30, 3.60), ('two', 4.30, 5.85), ('space', 6.45, 9.50)]
FADE, OPACITY = 0.5, 0.92
TYPE = {}
for sid, _, _ in SUBS:
    rgba = cv2.imread(os.path.join(ROOT, f'build/sub-{sid}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    al = rgba[..., 3:]
    # a faint, wide shade under the words only, so they hold on bright stone or sky without a visible box
    shade = 1 - 0.32 * np.clip(cv2.GaussianBlur(al[..., 0], (0, 0), 34) * 4.0, 0, 1)[..., None]
    TYPE[sid] = (cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, al, shade)


def frame(t):
    f = v4.frame(t)
    for sid, t0, t1 in SUBS:
        if t0 <= t < t1:
            a = v4.ease((t - t0) / FADE) * (1 - v4.ease((t - (t1 - FADE)) / FADE))
            rgb, al, shade = TYPE[sid]
            g = f.astype(np.float32) * (1 - (1 - shade) * a)
            g = g * (1 - al * a * OPACITY) + rgb * al * a * OPACITY
            return np.clip(g, 0, 255).astype(np.uint8)
    return f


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
    for i in range(int(round(DUR * FPS))):              # in order from frame 0, so v2-v4's grain matches exactly
        ff.stdin.write(frame(i / FPS).tobytes())
    ff.stdin.close()
    ff.wait()
    print('wrote build/video-silent.mp4')
