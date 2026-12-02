# Prime Piece: Christmas in Stone reel

Vertical 1080 × 1920, 30 fps, 9.5 s. **Status: v1.** Shot 1 uses the burgundy still with a slow push, standing in for
the Runway clip of light crossing the copper vein, which hasn't been added to this folder yet.

- `renders/prime-piece-christmas-in-stone_v1.mp4`: the finished reel with its own music bed and sound design
- `renders/prime-piece-christmas-in-stone_v1_sfx-only.mp4`: the same cut with only the sound-design cues, for adding
  a track from Instagram's sound library at upload instead (use the sounds offered to business accounts)
- `caption.txt`: the post caption. The price lives only here, not on screen.

## Timeline

| Time | Frames | Shot |
| --- | --- | --- |
| 0.00 – 2.77 | 0 – 82 | Burgundy piece, disc 900 px wide, centred at (540, 960). Push 100 → 103 % towards the ribbon |
| 2.77 – 5.27 | 83 – 157 | Ivory piece on a matched cut: same disc size and position, push continues 103 → 105.5 % |
| 5.27 – 9.50 | 158 – 284 | Both pieces, discs 400 px wide, ivory left, burgundy right (its copper vein points into the pair). Push 100 → 101.5 % |
| 5.77 – 9.50 | 173 – 284 | "Christmas in Stone" (Cormorant Garamond Light 92 px, baseline y 556) and "ONLY TWO MADE" (Inter Tight 30 px, 0.2 em tracking, baseline y 1390), warm ivory #F2EADB. Cut on, no motion |

## How it's made

- `scripts/render-type.mjs` renders the type to `build/type.png` using the site's own font files (`assets/fonts`, OFL).
- `scripts/build.py` composites and grades every frame and encodes `build/video.mp4`. The stills are only scaled,
  never retouched or regenerated. The linen is extended to 9:16 using texture taken from the stills' own linen.
  A soft light-pool grade darkens the linen towards the top and bottom, so the ivory type reads at about 4:1 contrast.
  The grade is masked off the discs, so the stone keeps the photos' exposure.
- `scripts/audio.py` synthesises the sound (nothing to license): a quiet pad with felt-piano notes, an airy swell
  into the first cut, a satin rustle on the cut to the ivory piece, and a soft stone knock as the bed resolves on the
  pair. Mixed to -14 LUFS, near-silent at the end so the loop restarts cleanly.

Rebuild (Python needs numpy, opencv-python-headless, scipy, soundfile, pyloudnorm):

```bash
NODE_PATH=$(npm root -g) node scripts/render-type.mjs
python3 scripts/audio.py
python3 scripts/build.py            # add --preview to write key frames to build/preview/ instead
ffmpeg -i build/video.mp4 -i build/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart renders/<name>.mp4
```

## Adding the Runway clip

Put the clip in `assets/footage/` and replace shot 1 (frames 0–82) with it. Trim the clip so its first frame is a
sharp, complete product frame, and cut on the frame where the light is brightest on the vein. Then line the ivory
shot up with the clip's last frame (disc size and position), so the matched cut still holds. Before using any section,
check it at 100 % against the burgundy still: drop any frames where the lettering shimmers or the vein shifts.

## Assets

- `assets/stills/`: the two supplied product photos, byte-for-byte (web-resolution WebP). Full-resolution originals
  would make the engraving sharper in shots 1 and 2, which are upscaled about 9 % and 26 %.
