"""Decode one already-extracted DDS texture for the browser; no artwork changes."""
import sys
from PIL import Image

with Image.open(sys.argv[1]) as image:
    image.save(sys.argv[2], format="WEBP", lossless=max(image.size) <= 512, quality=88, method=6)
