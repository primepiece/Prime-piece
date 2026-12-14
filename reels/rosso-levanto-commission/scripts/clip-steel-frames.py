"""A clean 3 s clip of the raw steel frames shot (IMG_0182) from the v2 reel: same grade, no text, no audio,
a slow 3 s push-in instead of the reel's one-beat move. 1080x1920, 30 fps.
Usage (from the reel folder): python3 scripts/clip-steel-frames.py -> renders/clip-steel-frames-3s.mp4
"""
import os, subprocess, importlib.util
import numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('reel', os.path.join(ROOT, 'scripts/build.py'))
reel = importlib.util.module_from_spec(spec); spec.loader.exec_module(reel)
W, H, FPS, DUR = reel.W, reel.H, 30, 3.0
SHOT = (0.0, DUR, 'photo', ('IMG_0182.jpeg', (590, 880, 864), (600, 850, 820)))
rng = np.random.default_rng(182)
out = os.path.join(ROOT, 'renders/clip-steel-frames-3s.mp4')
ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                       '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
                       '-movflags', '+faststart', out], stdin=subprocess.PIPE)
for k in range(int(DUR * FPS)):
    f = reel.grade(reel.shot_frame(SHOT, k / FPS))
    f += cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0, 0), 0.7)[..., None] * 2.6
    ff.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
ff.stdin.close(); ff.wait()
print('wrote', out)
