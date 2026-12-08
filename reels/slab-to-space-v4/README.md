# From Slab to Space v4: Instagram Reel

A 12 s Reel at 1080x1920 and 30 fps. It is v3 with the client's alcove shown before the close-up. v1–v3 are kept unchanged in their own folders.

| Time | Shot |
|---|---|
| 0–6 s | **unchanged from v3**: v2's opening and v3's workshop glimpse, rendered by v3's own code. |
| 6–6.4 s | the workshop push dissolves into the alcove, with the warm light blooming. |
| 6–7.8 s | the client's alcove (`interior-wide.jpg`), wider than v2. The camera drifts in onto the stone. |
| 7.4–7.8 s | the alcove dissolves into the macro on the stone. |
| 7.4–12 s | v3's close-up: the macro on the lamp-lit veining rising and pulling back in one perspective move. |
| 9.9–12 s | v2's closing, unchanged: the frame darkens, then PRIME PIECE / *One of One.* / primepiece.co.nz. |

## The alcove frame

- **What it shows:** the wall washed with lamplight, the glass shelf, the mirror, the cabinet and the stone under the lamp.
- **What it leaves out:** the top edge sits just below the model plane's stand, so the plane and the mirror reflection of the photographer stay out of frame.
- **Bottom edge:** the wider frame continues the photo's own bottom rows. That area falls away into shadow beneath the floating cabinet.

## Score

Original, synthesised in `scripts/audio.py`.

- It is v3's score, with the lock-up chord moved to 10 s.
- A bell is added as the camera dives into the stone.

## Files

- `renders/from-slab-to-space-v4.mp4`: with the score.
- `renders/from-slab-to-space-v4_no-music.mp4`: silent track.

## Rebuild

From this folder:

1. Render the video:

   ```bash
   python3 scripts/build.py
   ```

2. Render the score:

   ```bash
   python3 scripts/audio.py
   ```

3. Mux the video with the score:

   ```bash
   ffmpeg -i build/video-silent.mp4 -i build/score.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart renders/from-slab-to-space-v4.mp4
   ```
