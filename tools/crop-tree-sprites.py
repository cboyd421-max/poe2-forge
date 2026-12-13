"""Extract PoB's published sprite rectangles; preserve artwork and validate bounds."""
import json
from pathlib import Path
import sys
from PIL import Image

job = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
source = Path(job["source"]).resolve()
target = Path(job["target"]).resolve()
images = {}
try:
    for sprite in job["sprites"]:
        input_path = (source / sprite["input"]).resolve()
        output_path = (target / sprite["output"]).resolve()
        if input_path.parent != source or output_path.parent != target:
            raise ValueError("Sprite path escapes its declared directory")
        if str(input_path) not in images:
            images[str(input_path)] = Image.open(input_path)
        image = images[str(input_path)]
        x, y, width, height = (sprite[k] for k in ("x", "y", "w", "h"))
        if any(type(n) is not int for n in (x, y, width, height)) or min(x, y) < 0 or min(width, height) <= 0:
            raise ValueError("Invalid sprite rectangle")
        if x + width > image.width or y + height > image.height:
            raise ValueError("Sprite rectangle exceeds source image")
        image.crop((x, y, x + width, y + height)).save(
            output_path, format="WEBP", lossless=max(width, height) <= 512, quality=88, method=6
        )
finally:
    for image in images.values():
        image.close()
