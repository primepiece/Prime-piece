#!/usr/bin/env bash
# Christmas in Stone, candlelit reveal, fast cut: the approved Canva AI film (assets/footage/canva-candlelit-reveal.mov,
# 10.1 s) re-timed to about 6.3 s so it holds attention and loops. Each of its three shots is sped up separately,
# fastest at the start:
#   macro across the engraving   0.00-3.04 s  at 2.0x  ->  1.5 s
#   burgundy on the mantel       3.04-6.42 s  at 1.6x  ->  2.1 s
#   both pieces side by side     6.42-10.13 s at 1.4x  ->  2.65 s
# The soundtrack is time-stretched as a whole (pitch kept) to the new length. Output 1080x1920, 30 fps.
# Usage (from the reel folder): bash scripts/build-candlelit-fast.sh  ->  renders/prime-piece-christmas-in-stone_candlelit-fast.mp4
set -euo pipefail
IN=assets/footage/canva-candlelit-reveal.mov
OUT=renders/prime-piece-christmas-in-stone_candlelit-fast.mp4
V='scale=-2:1920:flags=lanczos,crop=1080:1920,unsharp=5:5:0.4'
ffmpeg -v error -y -i "$IN" -filter_complex "
[0:v]trim=0:3.0417,setpts=(PTS-STARTPTS)/2.0,$V[a];
[0:v]trim=3.0417:6.4167,setpts=(PTS-STARTPTS)/1.6,$V[b];
[0:v]trim=6.4167,setpts=(PTS-STARTPTS)/1.4,$V[c];
[a][b][c]concat=n=3:v=1:a=0,fps=30,format=yuv420p[v];
[0:a]atempo=1.612,aresample=48000,loudnorm=I=-14:TP=-1.5:LRA=11[au]" \
  -map '[v]' -map '[au]' -c:v libx264 -preset slow -crf 17 -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT"
echo "wrote $OUT"
