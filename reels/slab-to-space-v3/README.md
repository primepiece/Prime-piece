# From Slab to Space v3: Instagram Reel

An 11 s Reel at 1080x1920 and 30 fps. It refines v2's second half only. v2 (`../slab-to-space-v2`) and v1 (`../slab-to-space-reel`) are kept unchanged.

| Time | Shot | Source |
|---|---|---|
| 0–4 s | **unchanged from v2.** `scripts/build.py` calls v2's own code for these frames. | Canva film |
| 3.875–4.125 s | v2's dissolve, now into the workshop | |
| 4–5 s | the burgundy piece, a short settling push-in | real workshop clip |
| 5–6.5 s | cut on the beat to the banded piece; the camera pushes into its bands with a slight roll | real workshop clip |
| 6–6.5 s | vein-to-vein dissolve, with the lamp's warm light blooming in | |
| 6–11 s | the lamp-lit stone (see below) | `lamp-closeup.webp` |
| 8.9–11 s | v2's closing, unchanged: the frame darkens, then PRIME PIECE / *One of One.* / primepiece.co.nz | |

## The final shot (6–11 s)

It starts in macro on the veining. One continuous move then rises and pulls back:

- **Perspective:** the warp is set on the stone's flat surface, so it reads as a real camera move, not a zoom.
- **Roll:** it settles from 9° to level.
- **Focus:** the shallow-focus fall-off eases as the camera pulls back.
- **Glow:** the lamplight blooms softly off the polish.
- **Framing:** the stone fills the frame, and the lamp is only its glowing base in the corner.

## Score

Original, synthesised in `scripts/audio.py`.

- The first 4 s are v2's score note for note.
- A second, softer hit and a rolled Gmaj9 land on the vein-to-vein transition.
- It resolves under the lock-up.

## Files

- `renders/from-slab-to-space-v3.mp4`: with the score.
- `renders/from-slab-to-space-v3_no-music.mp4`: silent track.
- The photos, clip and lock-up are read from `../slab-to-space-reel` and `../slab-to-space-v2`.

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
   ffmpeg -i build/video-silent.mp4 -i build/score.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart renders/from-slab-to-space-v3.mp4
   ```
