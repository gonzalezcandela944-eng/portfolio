#!/bin/bash
# Compress source videos: full version, 6s silent loop and poster.
cd "$(dirname "$0")/.."
enc(){ n=$(basename "$1" | cut -d- -f1)
ffmpeg -nostdin -v error -y -i "$1" -vf scale=480:-2 -c:v libx264 -preset fast -crf 29 -pix_fmt yuv420p -c:a aac -b:a 80k -movflags +faststart public/video/$n.mp4
ffmpeg -nostdin -v error -y -ss 3 -t 6 -i "$1" -an -vf "scale=480:-2,fps=24" -c:v libx264 -preset fast -crf 29 -pix_fmt yuv420p -movflags +faststart public/loop/$n.mp4
ffmpeg -nostdin -v error -y -ss 3 -i "$1" -frames:v 1 -vf scale=720:-2 -q:v 4 public/video/$n.jpg; }
i=0; for f in source/video/*.mp4; do enc "$f" & i=$((i+1)); [ $((i%3)) = 0 ] && wait; done; wait
du -sh public/video public/loop; /bin/ls public/loop | wc -l
