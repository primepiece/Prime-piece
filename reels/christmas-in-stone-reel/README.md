# Prime Piece: Christmas in Stone reel

Launch: Saturday 5 December 2026. Vertical 1080 × 1920, 30 fps.

- **Latest: `renders/prime-piece-christmas-in-stone_v2.mp4`** (10.5 s): the campaign cut, with original piano-and-strings score
- `renders/prime-piece-christmas-in-stone_v1*.mp4` (9.5 s): the first cut, kept for reference
- `caption.txt`: the post caption. The price (NZ$89 each) lives only here, not on screen.

Both cuts are built from the two product stills. The Runway clip of light crossing the copper vein hasn't been added
to this folder. No Runway credits have been spent on this reel.

## v2 timeline

The score is in 3/4 at 72 bpm, so one bar is 2.5 s and the picture's beats fall on bar lines.

| Time | Frames | Shot |
| --- | --- | --- |
| 0.0 – 2.5 | 0 – 74 | Burgundy piece, disc 900 px. Slow push-in (100 → 106 %) towards the ribbon knot, copper vein and lettering |
| 2.5 – 5.0 | 75 – 149 | Cut on the bar line to the ivory piece, matched in size and position. The opposite move: a slow pull-back (106 → 100 %) |
| 5.0 – 6.5 | 150 – 194 | Reveal: one eased pull-back that brings the burgundy piece in beside the ivory piece (motion-blurred) |
| 6.5 – 10.5 | 195 – 314 | Both pieces, discs 470 px, ivory left and burgundy right (its copper vein points into the pair). A barely visible push (1.5 % over 4 s) |

Type fades in on a cosine ease and then holds, in warm near-black #2B2520 and soft brown #4A4139 on the lit linen:

| Line | Fade | Set in | Baseline |
| --- | --- | --- | --- |
| PRIME PIECE | 6.5 – 7.2 | Inter Tight 500, 28 px, 0.5 em tracking | y 330 |
| Christmas in Stone. | 6.7 – 7.5 (lands with the resolving chord) | Cormorant Garamond 500, 108 px | y 478 |
| Only two ever made. | 7.5 – 8.2 | Cormorant Garamond Italic, 54 px | y 1232 |
| AVAILABLE NOW | 8.1 – 8.8 | Inter Tight 500, 26 px, 0.42 em tracking | y 1338 |
| primepiece.co.nz | 8.25 – 8.95 | Inter Tight 400, 32 px | y 1394 |

Everything sits between y 300 and 1400, clear of Instagram's top bar and caption area, and inside the 3:4 grid crop.
The pieces span x 41–1039 at their widest row (y 860) and stay clear of the like/comment column lower down.

## How v2 is made

- `scripts/render-type-v2.mjs` renders each line to its own transparent PNG (`build/v2/type-*.png`) with the site's fonts.
- `scripts/build-v2.py` builds one scene with both pieces 900 px wide, 1012 px apart, on one linen surface:
  - The photos are only scaled, never retouched or regenerated. Each frame is resampled once, from a mip level no
    smaller than needed. A very light unsharp mask (0.2) offsets resampling softness.
  - The two photos cross-fade over the linen between the discs. Beyond the photos, the linen is synthesised from
    the photos' own linen (tone and texture), so there's no visible edge.
  - A soft key light from upper left (linear-light gain, warm falloff to the frame edges) is applied in scene space,
    so it stays consistent through every camera move. It's masked off the stone.
  - The camera: a push-in on the burgundy piece, a cut to the ivory piece, an opposite pull-back, then a Hermite-eased
    pull-back reveal that keeps each move's speed continuous. The reveal has 4-sample motion blur.
- `scripts/audio-v2.py` writes the score (original, synthesised here, no third-party licence needed):
  - Bars: Gmaj9 | Em9 | Asus4 → A7 | Dmaj9, felt piano with a melody over waltz-time chords.
  - Ensemble strings enter almost silently, build through the reveal and arrive with the headline at 7.5 s.
  - A synthesised hall reverb, faint room tone and a breath of air on the pull-back.
  - Mastered to -15 LUFS, -1.5 dBFS peak, near-silent at the end so the loop restarts cleanly.
- `scripts/qc.py` checks a finished render frame by frame: black frames, jumps other than the planned cut, brightness
  flicker, and the stone's mean colour against the source photos.

Rebuild (Python needs numpy, opencv-python-headless, scipy, soundfile, pyloudnorm):

```bash
NODE_PATH=$(npm root -g) node scripts/render-type-v2.mjs
python3 scripts/audio-v2.py
python3 scripts/build-v2.py            # about 15-20 min; --preview [frames...] writes key frames to build/v2/preview/
ffmpeg -i build/v2/video.mp4 -i build/v2/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -shortest -movflags +faststart renders/<name>.mp4
python3 scripts/qc.py renders/<name>.mp4 build/v2/contact.png
```

v1 is rebuilt the same way with `render-type.mjs`, `audio.py` and `build.py` (outputs in `build/`).

## Adding the Runway clip

Put the clip in `assets/footage/` and use it for shot 1 (0–2.5 s). Trim the clip so its first frame is a sharp,
complete product frame, and end it at 2.5 s with the disc at the size and position of the ivory shot's first frame,
so the matched cut holds. Before using any section, check it at 100 % against the burgundy still: drop any frames
where the lettering shimmers, the vein shifts or the ribbon changes shape.

## Assets

- `assets/stills/`: the two supplied product photos, byte-for-byte (web-resolution WebP). Full-resolution originals
  would make the engraving sharper in the close shots, where the ivory photo is upscaled up to about 33 %.
- `assets/fonts/`: Cormorant Garamond and Inter Tight, the site's fonts (OFL).
