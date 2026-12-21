"""
One-click local server that automatically reads all images from `photos/`
every time the page loads—so you never need to update any manifest file manually.

Run:
    python serve.py
Then open http://localhost:8000 in your browser.
"""

import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).parent
PHOTOS_DIR = ROOT / "photos"
SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"}


def scan_photos() -> list[dict]:
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    items = []
    for path in sorted(PHOTOS_DIR.iterdir()):
        if not path.is_file() or path.suffix.lower() not in SUPPORTED_EXTS:
            continue
        try:
            with Image.open(path) as img:
                w, h = ImageOps.exif_transpose(img).size
            items.append(
                {
                    "src": f"photos/{path.name}",
                    "name": path.name,
                    "width": w,
                    "height": h,
                }
            )
        except Exception:
            pass
    return items


class AutoPhotoHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if self.path.split("?")[0] == "/photos.json":
            payload = json.dumps(scan_photos()).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        super().do_GET()


def main() -> None:
    port = 8000
    server = ThreadingHTTPServer(("0.0.0.0", port), AutoPhotoHandler)
    print(f"Serving at http://localhost:{port} (auto-scanning photos/ folder)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
