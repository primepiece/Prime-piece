# From Slab to Space v2: Instagram Reel

A 9.5 s Reel at 1080x1920 and 30 fps. The first version, in `../slab-to-space-reel`, stays as it was.

- **First half:** from the Canva AI film (H3 Max, made from the real slab photos), sped up.
- **Second half:** from the real client photos, so the finished piece is exactly as it is.

| Time | Shot | Source |
|---|---|---|
| 0–2 s | macro glide across the raw slab | Canva film, 0–3 s at 1.5x |
| 2–4 s | the slab hanging from the crane | Canva film, 3–5.6 s at 1.3x |
| 4–5.5 s | the client's alcove in warm lamplight (0.25 s dissolve in, on the beat) | `interior-wide.jpg` |
| 5.5–9.5 s | push into the lamp-lit veining, darkening under PRIME PIECE / *One of One.* / primepiece.co.nz | `lamp-closeup.webp` |

## How it's put together

- **No text except the lock-up.**
- **Camera moves:** the moves on the photos are fast pushes that ease to a stop, so they read as a speed ramp rather than a slow zoom.
- **Crops:** the photo crops keep the model plane and the mirror reflection out of frame.
- **Score:** original, synthesised in `scripts/audio.py`.
  - It builds through the yard, with a riser into the turn at 4 s.
  - A soft hit and a major chord land as the warm alcove appears.
  - It resolves under the lock-up.

## Files

- `renders/from-slab-to-space-v2.mp4`: with the score.
- `renders/from-slab-to-space-v2_no-music.mp4`: silent track, for an Instagram or Canva library sound.
- `assets/footage/canva-v2.mp4`: the Canva AI film (Canva video `VAHdKx1WjJU`).
- `assets/type/type-brand.png`: the lock-up, rendered by `../slab-to-space-reel/scripts/render-type.mjs`.
- The photos are read from `../slab-to-space-reel/assets/photos`.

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
   ffmpeg -i build/video-silent.mp4 -i build/score.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart renders/from-slab-to-space-v2.mp4
   ```
