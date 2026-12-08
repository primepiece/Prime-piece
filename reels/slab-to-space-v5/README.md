# From Slab to Space v5: Instagram Reel

A 12 s Reel at 1080x1920 and 30 fps. It is v4 exactly, with three story subtitles added. v1–v4 are kept unchanged in their own folders.

- **Picture:** every frame is rendered by v4's own code (`../slab-to-space-v4/scripts/build.py`), so the picture, timing, transitions and closing lock-up are untouched.
- **Audio:** v4's audio track, copied bit for bit.
- **Check:** compared frame by frame with v4, nothing changes outside the subtitle band apart from encoding noise.

| Time | Subtitle | Over |
|---|---|---|
| 0.30–3.60 s | It started with a slab. | the slab macro and the crane shot |
| 4.30–5.85 s | One slab. Two unique pieces. | the two pieces in the workshop |
| 6.45–9.50 s | Crafted for your space. | the alcove and into the close-up; gone before the closing darkens at 9.9 s |

## Style

- **Type:** Cormorant Garamond 500 at 50 px, letter-spacing 0.07em, off-white `#F1EBE2` at 92 %.
- **Shadow and shade:** a soft shadow, plus a faint wide shade under the words only, so they hold on bright stone and sky without a visible box.
- **Position:** one line in the same place every time, with its baseline at 330 px.
  - That puts it in the upper band below Instagram's top bar.
  - It stays clear of the bottom caption area and the right-hand buttons.
- **Fades:** each subtitle fades in and out over 0.5 s and is gone before the next dissolve.

## Files

- `renders/from-slab-to-space-v5.mp4`: with the score.
- `renders/from-slab-to-space-v5_no-music.mp4`: silent track.

## Rebuild

From this folder:

1. Render the subtitle images to `build/sub-*.png`:

   ```bash
   NODE_PATH=$(npm root -g) node scripts/render-type.mjs
   ```

2. Render the video to `build/video-silent.mp4`:

   ```bash
   python3 scripts/build.py
   ```

3. Mux with v4's audio:

   ```bash
   ffmpeg -i build/video-silent.mp4 -i ../slab-to-space-v4/renders/from-slab-to-space-v4.mp4 -map 0:v -map 1:a -c copy -shortest -movflags +faststart renders/from-slab-to-space-v5.mp4
   ```
