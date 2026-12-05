#!/usr/bin/env sh
# Regenerates public/assets/icon.png: an original 512x512 RGBA icon (a magnifier
# over a play symbol on a violet-to-pink rounded square). Needs ImageMagick 7.
set -eu
cd "$(dirname "$0")/.."

magick \
  \( -size 512x512 xc:white -sparse-color Barycentric '0,0 #6D4AFF 511,511 #FF5C8A' \) \
  \( -size 512x512 xc:none -fill white -draw 'roundrectangle 16,16 495,495 112,112' \) \
  -alpha set -compose DstIn -composite \
  \( -size 512x512 xc:none -fill none -stroke white \
     -strokewidth 36 -draw 'circle 224,224 224,342' \
     -strokewidth 52 -draw 'line 314,314 400,400' \
     -stroke none -fill white -draw 'polygon 198,172 198,276 286,224' \) \
  -compose Over -composite \
  -strip -depth 8 -define png:color-type=6 -define png:exclude-chunks=date,time \
  public/assets/icon.png
