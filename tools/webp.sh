#!/bin/sh
# Convert the JPEGs in source/jpg/{img,video} to the WebP files the site serves.
# Usage: sh tools/webp.sh   (needs ImageMagick with WebP)
cd "$(dirname "$0")/.." || exit 1
for f in source/jpg/img/*.jpg source/jpg/video/*.jpg; do
  out="public/${f#source/jpg/}"
  magick "$f" -strip -quality 78 -define webp:method=6 "${out%.jpg}.webp" </dev/null
done
# phone cut-out: enough for a 1.5x canvas at 74% of the screen height
magick public/img/portrait.webp -resize x1100 -quality 82 -define webp:method=6 -define webp:alpha-quality=90 public/img/portrait-m.webp </dev/null
