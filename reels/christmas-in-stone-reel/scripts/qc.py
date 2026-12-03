"""Frame-by-frame QC of a finished render.

Usage: python3 scripts/qc.py renders/<file>.mp4 [contact.png]
Reports: black or near-black frames, frame-to-frame jumps (anything other than the planned cut at 2.5 s
stands out), brightness flicker, and the stone's mean colour per shot compared with the source photos.
Optionally writes a contact sheet of every 9th frame.
"""
import sys, subprocess
import numpy as np, cv2

path = sys.argv[1]
W, H = 270, 480
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo',
                      '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(np.float32)
n = len(frames)
luma = frames @ np.array([0.2126, 0.7152, 0.0722], np.float32)
mean = luma.mean((1, 2))
print(f'{n} frames, {n / 30:.2f} s')
print('darkest frame mean luma: %.1f (frame %d)' % (mean.min(), mean.argmin()))
black = np.where(mean < 20)[0]
print('black frames:', list(black) if len(black) else 'none')
diff = np.abs(np.diff(luma, axis=0)).mean((1, 2))
order = np.argsort(-diff)[:6]
print('largest frame-to-frame changes (frame -> next: mean abs luma diff):')
for i in sorted(order):
    print(f'   {i:3d} -> {i + 1:3d}: {diff[i]:.2f}')
# flicker: second difference of mean brightness (a smooth move has near-zero curvature)
curv = np.abs(np.diff(mean, 2))
curv[73:76] = 0                                    # ignore the planned cut at frame 75
print('max brightness flicker (2nd difference of mean luma, cut excluded): %.3f at frame %d' % (curv.max(), curv.argmax() + 1))
if len(sys.argv) > 2:
    picks = list(range(0, n, 9))
    cols = 12
    rows = (len(picks) + cols - 1) // cols
    sheet = np.full((rows * H // 2, cols * W // 2, 3), 255, np.uint8)
    for k, f in enumerate(picks):
        r, c = divmod(k, cols)
        im = cv2.resize(frames[f].astype(np.uint8), (W // 2, H // 2), interpolation=cv2.INTER_AREA)
        cv2.putText(im, str(f), (4, 14), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (40, 40, 40), 1, cv2.LINE_AA)
        sheet[r * H // 2:(r + 1) * H // 2, c * W // 2:(c + 1) * W // 2] = im
    cv2.imwrite(sys.argv[2], cv2.cvtColor(sheet, cv2.COLOR_RGB2BGR))
    print('contact sheet:', sys.argv[2])

# ---- product colour: mean colour inside each disc (inner 90% radius) vs the source photo
import importlib.util, os
spec = importlib.util.spec_from_file_location('b2', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build-v2.py'))
b2 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b2)


def disc_mean(img, cx, cy, r):
    yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]]
    m = np.hypot(xx - cx, yy - cy) < 0.9 * r
    return img[m].reshape(-1, 3).mean(0)


src = {0: disc_mean(cv2.cvtColor(cv2.imread(os.path.join(b2.ROOT, 'assets/stills/ivory-ribbon.webp')), cv2.COLOR_BGR2RGB).astype(float), *b2.IV_C),
       1: disc_mean(cv2.cvtColor(cv2.imread(os.path.join(b2.ROOT, 'assets/stills/burgundy-ribbon.webp')), cv2.COLOR_BGR2RGB).astype(float), *b2.BU_C)}
print('stone colour, render vs source (mean RGB inside the disc):')
for f in (0, 112, 250, n - 1):
    img = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'select=eq(n\\,{f})', '-frames:v', '1',
                                        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout,
                        np.uint8).reshape(1920, 1080, 3).astype(float)
    O, z = b2.camera(f / b2.FPS)
    for k, p in enumerate(b2.PIECES):
        cx, cy, r = O[0] + z * p['c'][0], O[1] + z * p['c'][1], z * b2.R_SCENE
        if cx - r < 0 or cx + r > 1080:
            continue
        got = disc_mean(img, cx, cy, r)
        print(f'   frame {f:3d} {"ivory" if k == 0 else "burgundy":8s} render {got.round(1)}  source {src[k].round(1)}  max diff {np.abs(got - src[k]).max():.1f}')
