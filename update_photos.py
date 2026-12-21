"""
Optional static manifest generator (only needed if deploying to GitHub Pages / Netlify).
For local use, just run `python serve.py` and it reads `photos/` automatically.
"""

import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).parent
PHOTOS_DIR = ROOT / "photos"
MANIFEST_JSON = ROOT / "photos.json"
SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"}


def main() -> None:
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    items = []

    for path in sorted(PHOTOS_DIR.iterdir()):
        if not path.is_file() or path.suffix.lower() not in SUPPORTED_EXTS:
            continue
        try:
            with Image.open(path) as img:
                transposed = ImageOps.exif_transpose(img)
                w, h = transposed.size
            items.append(
                {
                    "src": f"photos/{path.name}",
                    "name": path.name,
                    "width": w,
                    "height": h,
                }
            )
        except Exception as exc:
            print(f"Skipping {path.name}: {exc}")

    MANIFEST_JSON.write_text(json.dumps(items, indent=2), encoding="utf-8")
    print(f"Generated {MANIFEST_JSON.name} with {len(items)} photo(s).")


if __name__ == "__main__":
    main()
