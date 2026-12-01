# Prime Piece — "One of One" V3 (campaign cut)

1080 × 1920, 30 fps, 12.5 s, built to loop (the last frame is black, the first is "52" on black). `index.html` is V3.
No voice; add music in the Instagram app.

- 9:16 Reel: `renders/prime-piece-one-of-one_v3_9x16.mp4`
- 4:5 feed/ads: `renders/prime-piece-one-of-one_v3_4x5.mp4`. Rendered from `archive/v3-index-4x5.html` (same film, the
  sculpture reframed to fit a 4:5 window): copy it to the project root as `index-4x5.html`, render with
  `-c index-4x5.html`, delete the copy, then `ffmpeg -vf crop=1080:1350:0:295`. Every text element sits in y 288–1248.
- Covers: `renders/prime-piece-one-of-one_v3_cover_9x16.jpg` (upload as the Reel cover) and `_cover_grid-3x4.jpg`
  (what the profile grid shows: the whole sculpture and plinth).

| Film time | Beat | File |
| --- | --- | --- |
| 0.0 – 1.5 | "52" cut from White Haven marble on black; "boards. No two alike." | `compositions/v3-open.html` |
| 1.53 – 1.95 | Zoom through the stone of the 5 into the marble | same |
| 1.95 – 3.57 | Six boards, silhouette locked, stone changing, one slow push (all board photos share one studio set) | same |
| 3.78 – 5.1 | Board dims; "12" in marble, "remain." | same |
| 5.1 – 6.5 | "Only the beginning." over the plinth edge and the showroom plinth (real footage) | `compositions/v3-world.html` |
| 6.53 – 8.23 | Pink onyx side table (client home) · vessel basin | same |
| 8.23 – 12.5 | Sculpture plinth (client home), held; dims under the reveal; black at the end | same |
| 9.55 – 12.5 | PRIME PIECE · One of One. · Natural stone · Auckland | `compositions/v3-reveal.html` |

Cut from V2.1 on purpose: the "SERVING BOARDS" kicker and "In just two months." (positioned the brand as a board shop),
the category plates and labels (read as website navigation), the red marble sweep (motion-blurred), the engraved-sign
"bespoke" shot (soft, reads as signage). Kept with a caveat: the vessel basin image reads as a render; replace it with a
photo of an installed basin when one exists.

Before posting: confirm "52" and "12". On 1 Dec boards.html (origin/main) lists 38 boards & platters, 24 sold, 14 available.

---

# Prime Piece — "One of One" (V2, 150th post)

Vertical 1080 × 1920, 30 fps, 11.9 s. **Status: V2, ready to post once the hook numbers are confirmed (below).**
`index.html` is V2. No voice; add music in the Instagram app.

- Render: `renders/prime-piece-one-of-one_v2.1.mp4` · feed crop `renders/prime-piece-one-of-one_v2.1_4x5.mp4` (v2.1 = V2 with the client-home plinth shot; `_v2` files are the previous cut)
- Re-render: `npx hyperframes render -q high -o renders/<name>.mp4`

| Film time | What | File |
| --- | --- | --- |
| 0.0 – 3.3 | Six boards, 0.55 s cuts (Volcanic Ash, Emerald Vein, White Haven, Pink Storm, Golden Dune, Teal Tide). "In just two months." / "52 boards crafted." / "Only 12 remain." | `compositions/v2-hook.html` |
| 3.3 – 5.5 | Stone macros from the plinth footage (red marble sweep, polished plinth edge, veining under the book). "Every piece, different." | `compositions/v2-atelier.html` |
| 5.06 – 5.5 | The frame closes into an 840 × 1050 plate | same |
| 5.5 – 8.9 | Furniture (pink onyx side table) · Plinths (green-veined plinth with a bronze sculpture in a client's home, push-in anchored at the top so the sculpture is never cut) · Basins (vessel basin) · Bespoke (engraved sign); plate collapses to a hairline | same |
| 8.9 – 11.9 | Hairline draws in; PRIME PIECE letter by letter; *One of One.* | `compositions/v2-reveal.html` |

Type: Cormorant Garamond Light/Light Italic for every line, Inter Tight 500 caps (0.34em tracking) for labels; ivory #EFE6D6
on #12100E. Grade: one restrained Product Polish treatment (slight warmth) on every image and clip via `data-color-grading`.

**Before posting, confirm the hook numbers.** They are the owner's figures, not checked against site data. On 30 Nov
boards.html listed 38 boards & platters, 14 available; 29 boards/platters were added in Oct–Nov. Change the lines in
`compositions/v2-hook.html` (`#h-l1`–`#h-l3`) and re-render if they differ.

Framing: the 1800 px board photos carry a PRIME PIECE watermark under each board; the hook shows them at 1.263× anchored
to the top so the watermark stays out of frame. The basin plate is the supplied image (it reads as a render; swap in a
photo of an installed basin when there is one).

Kept warnings: hook lines sit at ~1.0 s each by brief (3 lines in ~3 s), just under HyperFrames' read-time floor.

V1 ("Gone.") follows. Its root is `archive/v1-index.html`: copy it over `index.html` to re-render V1.

---

# Prime Piece — "Gone." (One of One reel)

Vertical 1080 × 1920, 30 fps, 16.65 s. **Status: v1, ready to post.** No voice; add music in the Instagram app.

- Render: `renders/prime-piece-one-of-one_v1.mp4` · feed crop `renders/prime-piece-one-of-one_v1_4x5.mp4` (1080×1350)
- Check: `npm run check` · Preview: `npx hyperframes preview` · Re-render: `npx hyperframes render -q high -o renders/<name>.mp4`
- In a cloud container without a system Chrome, export `HYPERFRAMES_BROWSER_PATH` and `PRODUCER_HEADLESS_SHELL_PATH` to the Playwright Chromium builds first.

## Timeline

| Film time | What | File |
| --- | --- | --- |
| 0.0 – 2.5 | Emerald Vein II, III, IV lit in a dimmed grid. "Listed Friday." → "Gone by Monday." Sold stamps at 1.3 / 1.52 / 1.74 | `compositions/collection.html` |
| 2.5 – 3.5 | Camera pulls back: the three are tiles in the 38-piece boards & platters collection | same |
| 3.6 – 4.97 | The other 21 sold pieces darken one by one; count runs 3 → 24 | same |
| 5.05 – 7.6 | "of 38 already found a home." Source line on screen | same |
| 7.6 – 10.9 | Engraved "one of one" sign → book on red marble. "Nobody can recreate it." | `compositions/oneofone.html` |
| 10.9 – 13.35 | Plinths. / Basins. / Tables. | `compositions/range.html` |
| 13.35 – 16.65 | Logo, "When it's gone, it's gone.", primepiece.co.nz, Link in bio | `compositions/endcard.html` |

## Every claim, checked (30 Nov 2026)

| On screen | Source |
| --- | --- |
| Emerald Vein II, III, IV "Listed Friday. Gone by Monday." | Added to boards.html Fri 27 Nov ~12:53 NZDT; marked sold Mon 30 Nov 08:06 NZDT (git history) |
| "24 of 38 already found a home." | boards.html product data: 38 serving boards & platters, 24 with `sold: true` |
| Which tiles darken | The real sold flags, tile by tile. The grid shows every board & platter on the site |

No revenue, order counts, discount codes or collab details appear in the film. Re-check the count before reposting after
new boards are listed: the grid and the number come from boards.html as of 30 Nov.

## Media

- `assets/footage/plinth-collection.mp4`: Prime Piece's own One of One plinth collection reel. Only caption-free stretches are
  used (15.25–16.85 s, 24.6–25.4 s, 27.4–29.1 s); its own audio is muted.
- `assets/grid/`: the 38 board & platter photos from the site, cropped to 432 × 480.
- `assets/products/`: Emerald Vein II–IV, the tiger onyx basin, a real-home side table photo (no watermark), the cream logo.
- Fonts: Cormorant Garamond and Inter Tight (the site's fonts, OFL). SFX: HyperFrames' bundled set.

## Music

Add a track in Instagram at upload, with the original audio (the stamps, whoosh and impact) at about 100% and music at about
25–35%. Pick a track with a strong hit you can line up with 4.97 s, where the count lands on 24. On a business account use
Instagram's sounds cleared for commercial use.

## Review notes (v1)

- Measured: `hyperframes check` passes (one warning kept: nested media timing in `oneofone.html` is local on purpose).
  Loudness of the effects-only mix measured, not heard.
- Fixed in review: tiles 1–2 vanished because they shared ids with the title lines; sold tiles lost their dimming because
  `fromTo` rendered its start state at build time (`immediateRender: false`); "Plinths."/"Tables." switched to charcoal for contrast.
- Weakest shot: "Tables." uses a phone photo with flat light. Swap in a better real-room table shot when you have one.
