"""Christmas in Stone, candlelit reveal, 5 s cut with the Prime Piece lock-up.

The Canva AI film (assets/footage/canva-candlelit-reveal.mov, 10.1 s) is re-timed shot by shot, fastest at the start:
    engraving macro   0.00-3.04 s   at 2.8x   ->  0.00-1.09
    burgundy, mantel  3.04-6.42 s   at 2.2x   ->  1.09-2.62
    the pair          6.42-10.13 s  at 1.56x  ->  2.62-5.00
From 3.55 s the picture darkens and softens under the lock-up (the same close as From Slab to Space: same PNG, same
grade-down, same 12 px rise), which fades in from 3.75 s. Over the last 0.45 s the picture fades to black while the
lock-up holds. The soundtrack is time-stretched (pitch kept) to 5 s, fades out over the last 0.7 s, -14 LUFS.
Usage (from the reel folder): python3 scripts/build-candlelit-5s.py
"""
import os, subprocess
import cv2, numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets/footage/canva-candlelit-reveal.mov')
OUT = os.path.join(ROOT, 'renders/prime-piece-christmas-in-stone_candlelit-5s.mp4')
W, H, FPS, DUR = 1080, 1920, 30, 5.0
SHOTS = [(0.0, 3.0417, 2.8), (3.0417, 6.4167, 2.2), (6.4167, 10.125, None)]   # None: fill to DUR
DARK, BRAND_IN, FADE = 3.55, 3.75, 0.45
CUT_FRAMES = {73, 154}                               # first source frame of shots 2 and 3 (24 fps)

rgba = cv2.imread(os.path.join(ROOT, 'assets/type-brand.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
BRAND = (cv2.cvtColor(rgba[..., :3], cv2.COLOR_BGR2RGB) * 255, rgba[..., 3:])


def ease(u):
    u = min(max(u, 0.0), 1.0)
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2


def source_time(t):
    t0 = 0.0
    for i, (a, b, s) in enumerate(SHOTS):
        if s is None:
            s = (b - a) / (DUR - t0)
        d = (b - a) / s
        if t < t0 + d or i == len(SHOTS) - 1:
            return min(a + (t - t0) * s, b - 1 / 48)
        t0 += d


def main():
    # decode the source once at output size (cover-scaled, light sharpen)
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', SRC, '-vf',
                        f'scale=-2:{H}:flags=lanczos,crop={W}:{H},unsharp=5:5:0.4', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                       stdout=subprocess.PIPE, check=True)
    src = np.frombuffer(p.stdout, np.uint8).reshape(-1, H, W, 3)
    n_src = len(src)
    tmp = OUT + '.video.mp4'
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                           '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', tmp],
                          stdin=subprocess.PIPE)
    rng = np.random.default_rng(7)
    for i in range(int(round(DUR * FPS))):
        t = i / FPS
        st = source_time(t + 0.5 / FPS) * 24                 # source frame position, blended between neighbours
        k = min(int(st), n_src - 1)
        w = st - int(st)
        f = src[k].astype(np.float32)
        if w > 0.02 and k + 1 < n_src and k + 1 not in CUT_FRAMES:   # never blend across a cut
            f = f * (1 - w) + src[k + 1].astype(np.float32) * w
        if t >= DARK:                                        # the close: darken and soften under the lock-up
            d = ease((t - DARK) / 0.8)
            f = (f * (1 - d * 0.5) + cv2.GaussianBlur(f, (0, 0), 3.0) * d * 0.5) * (1 - 0.70 * d)
        if t >= DUR - FADE:                                  # fade the picture out to black, lock-up holds
            f *= 1 - ease((t - (DUR - FADE)) / FADE)
        if t >= BRAND_IN:
            a = ease((t - BRAND_IN) / 0.45)
            rgb, al = BRAND
            dy = int(round(12 * (1 - a)))
            if dy:
                rgb, al = np.roll(rgb, dy, 0), np.roll(al, dy, 0)
            f = f * (1 - al * a) + rgb * al * a
            f += cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0, 0), 0.7)[..., None] * 1.5
        ff.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close()
    ff.wait()
    tempo = 10.125 / DUR
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-i', SRC, '-filter_complex',
                    f'[1:a]atempo={tempo ** 0.5:.5f},atempo={tempo ** 0.5:.5f},atrim=0:{DUR},'
                    f'afade=t=out:st={DUR - 0.7}:d=0.7,aresample=48000,loudnorm=I=-14:TP=-1.5:LRA=11[a]',
                    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', str(DUR),
                    '-movflags', '+faststart', OUT], check=True)
    os.remove(tmp)
    print('wrote', OUT)


if __name__ == '__main__':
    main()
