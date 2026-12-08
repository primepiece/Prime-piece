"""Christmas in Stone, v4: the 8-second cut. 1080x1920, 30 fps, no music (post it with a trending Instagram sound).

  0.0 - 2.0  burgundy ribbon close-up (v3's first shot, held longer)      "I only made / two of these."
  2.0 - 4.0  the engraving, then the pull-back to the whole piece (v3)    "Solid natural stone." from 3.0
  4.0 - 8.0  the candlelit mantel: the hands-free end of the Canva AI clip "Brought out / every Christmas." (cream, over a soft dark fall-off at the top)
             (assets/footage/canva-ai-pov.mp4, 14.45 s to its end: about 0.6 s, played slowly forwards and back
             so the candles keep flickering, with a slow push-in)

The end cuts straight back to the start, so the reel loops.

Usage (from the reel folder): python3 scripts/build-v4.py [--preview <seconds...>]  ->  build/v4/video.mp4
"""
import importlib.util, os, subprocess, sys
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('v3', os.path.join(ROOT, 'scripts/build-v3.py'))
v3 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v3)
FPS, W, H, DUR = 30, 1080, 1920, 8.0

v3.DUR = DUR
v3.SHOTS = [
    (0.0, 2.0, 'burgundy', [(0.0, 560, 235, 1010, 2.25), (2.0, 560, 235, 1010, 2.5)], v3.ease_out),
    (2.0, 4.0, 'burgundy', [(2.0, 577, 712, 1060, 1.50), (2.5, 577, 712, 1060, 1.58),
                            (3.2, 559, 719, 1090, 0.88), (4.0, 559, 719, 1090, 0.90)], v3.ease),
    (4.0, 8.0, 'burgundy', [(4.0, 559, 719, 1090, 0.90), (8.0, 559, 719, 1090, 0.90)], v3.ease),  # unused: mantel below
]
v3.CAPTIONS = [('two', 0.0, 2.0), ('stone', 3.0, 4.0)]
for cid in ('two', 'stone', 'every'):
    rgba = cv2.imread(os.path.join(ROOT, f'build/v3/type-{cid}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    v3.TYPE[cid] = (cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, rgba[..., 3:])

# ---- the mantel: hands-free frames of the AI clip
CLIP_START = 14.45
raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(CLIP_START), '-i', os.path.join(ROOT, 'assets/footage/canva-ai-pov.mp4'),
                      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
CW, CH = 768, 1344
CLIP = np.frombuffer(raw, np.uint8).reshape(-1, CH, CW, 3).astype(np.float32)
K = len(CLIP)
DISC = (330, 760)                     # the keepsake's centre in the clip's frame (768x1344)


yy = np.arange(H, dtype=np.float32)[:, None, None]
VIGNETTE = 1 - 0.5 * np.clip(1 - yy / 820, 0, 1) ** 1.6     # 50 % darker at the very top, none below y 820


def mantel(t):
    u = t - 4.0
    # forwards and back through the clean frames at 40 % speed, blending neighbours for smooth flicker
    pos = (u * 24 * 0.4) % (2 * (K - 1))
    pos = pos if pos <= K - 1 else 2 * (K - 1) - pos
    i0 = int(np.floor(pos)); i1 = min(i0 + 1, K - 1); a = pos - i0
    src = CLIP[i0] * (1 - a) + CLIP[i1] * a
    z = 1.0 + 0.07 * v3.ease(u / 4.0)
    s = H / CH * z                                       # cover the frame height, then push in
    cx = CW / 2 + (DISC[0] - CW / 2) * 0.35 * v3.ease(u / 4.0)   # drift gently towards the piece
    cy = CH / 2 + (DISC[1] - CH / 2) * 0.35 * v3.ease(u / 4.0)
    M = np.float32([[s, 0, W / 2 - s * cx], [0, s, H / 2 - s * cy]])
    f = cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    f *= VIGNETTE                                        # candlelit fall-off at the top, so the caption reads
    rgb, al = v3.TYPE['every']
    ca = 1.0 if u >= 0.07 else v3.ease_out(u / 0.07)
    f = f * (1 - al * ca) + rgb * al * ca
    f += v3.rng.standard_normal((H, W, 1)).astype(np.float32) * 1.2
    return np.clip(f, 0, 255).astype(np.uint8)


def frame(t):
    return mantel(t) if t >= 4.0 else v3.render(t, v3.blur_for(t))


if __name__ == '__main__':
    out = os.path.join(ROOT, 'build/v4')
    os.makedirs(out, exist_ok=True)
    if '--preview' in sys.argv:
        os.makedirs(os.path.join(out, 'preview'), exist_ok=True)
        for a in sys.argv[sys.argv.index('--preview') + 1:]:
            cv2.imwrite(os.path.join(out, 'preview', f't{float(a):05.2f}.png'), cv2.cvtColor(frame(float(a)), cv2.COLOR_RGB2BGR))
        sys.exit()
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                           '-i', '-', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-map', '0:v', '-map', '1:a',
                           '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k',
                           '-shortest', '-movflags', '+faststart', os.path.join(out, 'video.mp4')], stdin=subprocess.PIPE)
    for i in range(int(round(DUR * FPS))):
        ff.stdin.write(frame(i / FPS).tobytes())
    ff.stdin.close()
    ff.wait()
    print('wrote build/v4/video.mp4')
