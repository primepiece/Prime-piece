# From Slab to Space: Instagram Reel

20 s, 1080x1920, 30 fps. Made only from the supplied photos and workshop clip: they are cropped, scaled and moved, with one light grade over the whole film. The stone is never retouched or regenerated.

| Time | Scene | Source | Caption |
|---|---|---|---|
| 0–2 s | Hook: the veining, tilting up to the lamp's glow | `lamp-closeup.webp` | It started with a slab. |
| 2–6 s | Origin: wide push-in on the slab on the crane, then a pan along the red vein | `slab-crane-2.webp`, `slab-crane-1.webp` | One extraordinary / *piece of nature.* |
| 6–12 s | Transformation: the workshop clip (both pieces), then a close crop of each piece | `workshop-two-pieces.mp4`, `piece-burgundy.jpg`, `piece-banded.jpg` | One slab. / *Two individual pieces.* |
| 12–17 s | Reveal: the client's alcove, then a slow push into the lamp-lit veining | `interior-wide.jpg`, `lamp-closeup.webp` | Made for your space. |
| 17–20 s | Close: the stone softly darkened, with the lock-up | `lamp-closeup.webp` | PRIME PIECE / *One of One.* / primepiece.co.nz |

## Editing choices

- **Crops:** the shoe, floor tiles, packaging, the model plane and the mirror reflection of the photographer are all kept out of frame.
- **Ending and loop:** the film ends close to where it starts, so the Reel loops cleanly.
- **Transitions:** cuts fall on the beat. There are three short dissolves:
  - into the workshop clip;
  - into the alcove;
  - from the alcove into the lamp close-up.
- **Captions:** set in the site's fonts (Cormorant Garamond and Inter Tight).
  - They sit in the upper third, clear of Instagram's top bar, bottom caption area and side buttons.
  - Each one fades in with a 12 px rise; nothing bounces.
- **Score:** original, synthesised in `scripts/audio.py`, so it needs no licence.
  - It is a warm pad with felt piano.
  - A low pulse joins at the transformation, and a riser leads into a resolving chord on the final reveal at 17 s.
  - Mastered to -14 LUFS.

## Files

- `renders/from-slab-to-space.mp4`: the finished Reel, with the score.
- `renders/from-slab-to-space_no-music.mp4`: the same edit with a silent track, for posting with a trending or Canva library sound.
- `caption.txt`: a suggested post caption.
- `assets/`: the source photos, the clip and the fonts.

## Rebuild

From this folder:

1. Render the caption images to `build/type-*.png`:

   ```bash
   NODE_PATH=$(npm root -g) node scripts/render-type.mjs
   ```

2. Render the video to `build/video-silent.mp4`:

   ```bash
   python3 scripts/build.py
   ```

3. Render the score to `build/score.wav`:

   ```bash
   python3 scripts/audio.py
   ```

4. Mux the video with the score:

   ```bash
   ffmpeg -i build/video-silent.mp4 -i build/score.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart build/from-slab-to-space.mp4
   ```

The workshop clip is only 512x910, so the transformation scene is the softest part of the film. A full-resolution export of the clip from your phone would sharpen it noticeably.
