# Prime Piece: Christmas in Stone reel

Launch: Saturday 5 December 2026. Vertical 1080 × 1920, 30 fps.

- **Latest: `renders/prime-piece-christmas-in-stone_v4-8s_no-music.mp4`** (8 s, silent track: add a trending sound in
  Instagram). Built by `scripts/build-v4.py`:
  - 0–2 s: the ribbon close-up, with "I only made / two of these."
  - 2–4 s: the pull-back reveal from v3, with "Solid natural stone."
  - 4–8 s: the candlelit mantel, with "Brought out / every Christmas." This is the hands-free last 0.6 s of an
    AI-generated Canva clip (`assets/footage/canva-ai-pov.mp4`), played slowly forwards and back, with a push-in.
  - The rest of that clip (AI hands) isn't used.
- `renders/prime-piece-christmas-in-stone_v3-hook.mp4` (10 s): the hook cut (see v3 below)
  - `..._v3-hook_no-music.mp4`: the same picture with a silent track, to post with a trending sound from Instagram's library
  - `caption-v3.txt`: its caption
- `renders/prime-piece-christmas-in-stone_v2.mp4` (10.5 s): the slow campaign cut, with original piano-and-strings score
- `renders/prime-piece-christmas-in-stone_v1*.mp4` (9.5 s): the first cut, kept for reference
- `caption.txt`: the v1/v2 caption. It says NZ$89 each; the website charges $79, so check the price before reusing it.

## v3: the hook cut

The 7 Dec carousel didn't travel, so v3 is built for the first second: a caption is on screen from frame 0, every
shot is one beat or two of a 120 bpm score, and the payoff lands with a reveal at 3 s. It uses all five campaign stills.

| Time | Shot | Caption | Sound |
| --- | --- | --- | --- |
| 0.0 – 1.0 | Burgundy ribbon knot and copper vein, close, pushing in | Not glass. | glass ting |
| 1.0 – 2.0 | Ivory ribbon knot, close, drifting | Not ceramic. | ceramic clink |
| 2.0 – 3.0 | The whole "MERRY CHRISTMAS" engraving, then a fast eased pull-back (motion-blurred) | none | stone knock, riser |
| 3.0 – 4.0 | The burgundy piece revealed on its stand | *Solid natural stone.* | stone knock; groove drops in |
| 4.0 – 5.0 | The ivory piece | *Each one of one.* | |
| 5.0 – 7.0 | Candlelit mantel, slow push | Brought out *every Christmas.* (cream on the wall) | |
| 7.0 – 8.0 | The campaign pair ("Christmas in Stone." is in the image) | none | |
| 8.0 – 10.0 | End card ("A gift unlike any other. Only two available. primepiece.co.nz" is in the image) | none | groove stops, chord rings out |

The end is near-silent and cuts back to the hook, so the reel loops. Captions sit in the upper third (y 313–570),
clear of Instagram's top bar and inside the 3:4 grid crop; the products sit below them, clear of the caption area.

- `scripts/render-type-v3.mjs` renders the captions (Cormorant Garamond, the site's font) to `build/v3/type-*.png`.
- `scripts/build-v3.py` builds the picture. The 4:5 stills are only scaled and moved. Each is set on a larger
  canvas whose margins continue the photo (mirrored texture at the edge, fading to a soft blur with matching
  grain), so the product can sit low in the 9:16 frame with room for the caption above. Close-ups are enlarged
  about 2× (the stills are 1122 px wide), with a light unsharp mask; full-resolution photos would make them sharper.
- `scripts/audio-v3.py` writes the score, synthesised here (no licence needed): struck glass, ceramic and stone for
  the hook, then kick, snap, shaker, bass, felt piano and bells over Dmaj9 | Bm7 | Dmaj9 | Bm9 | Gmaj9 | Em9 |
  A7sus4 | Dmaj9. Mastered to -14 LUFS, peaks under -1 dBFS.

```bash
NODE_PATH=$(npm root -g) node scripts/render-type-v3.mjs
python3 scripts/audio-v3.py
python3 scripts/build-v3.py            # about 1.5 min; --preview <seconds...> writes frames to build/v3/preview/
ffmpeg -i build/v3/video.mp4 -i build/v3/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -shortest -movflags +faststart renders/<name>.mp4
```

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

- `assets/stills/`: the supplied photos, byte-for-byte (web-resolution WebP): `burgundy-ribbon.webp` and
  `ivory-ribbon.webp` (v1, v2), and the 4:5 campaign set used by v3 (`*-4x5.webp`, `mantel.webp`, `campaign-pair.webp`,
  `end-card.webp`). Full-resolution originals
  would make the engraving sharper in the close shots, where the ivory photo is upscaled up to about 33 %.
- `assets/fonts/`: Cormorant Garamond and Inter Tight, the site's fonts (OFL).

## Candlelit reveal: fast cut

`renders/prime-piece-christmas-in-stone_candlelit-fast.mp4` (6.3 s, 1080x1920, 30 fps) is the Canva AI candlelit
reveal film (`assets/footage/canva-candlelit-reveal.mov`, 10.1 s, kept unchanged) re-timed for retention. Each shot is
sped up separately, fastest at the start: the engraving macro at 2.0x (1.5 s), the burgundy keepsake on the mantel at
1.6x (2.1 s), and the pair at 1.4x (2.65 s). The soundtrack is time-stretched to the new length with its pitch kept,
then normalised to -14 LUFS. Rebuild with `bash scripts/build-candlelit-fast.sh`. In Canva it is video
`VAHdLX_T0jU`. Not published.

## Candlelit reveal: 5 s cut with lock-up

`renders/prime-piece-christmas-in-stone_candlelit-5s.mp4` (5.0 s, 1080x1920, 30 fps), built by
`python3 scripts/build-candlelit-5s.py`. Same source film, re-timed harder: the engraving macro at 2.8x (1.1 s), the
burgundy on the mantel at 2.2x (1.5 s) and the pair at about 1.56x (2.4 s), frame-blended but never across a cut. From
3.55 s the picture darkens and softens under the Prime Piece lock-up (`assets/type-brand.png`, the same one as the
From Slab to Space reels), which rises in from 3.75 s. The picture fades to black over the last 0.45 s while the
lock-up holds. The soundtrack is time-stretched to 5 s with pitch kept, fades out over the last 0.7 s, -14 LUFS.
In Canva it is video `VAHdLjbOL5E`. Not published. The 6.3 s cut above is kept.
