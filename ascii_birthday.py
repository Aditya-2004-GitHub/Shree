"""
ASCII Photo Reveal Animation (Desktop Full-Width Edition)
---------------------------------------------------------
Converts photos into animated ASCII art in a full-screen / full-width Pygame window.
- Automatically fits each photo to your screen while preserving its exact aspect ratio.
- If there are more than 10 photos, groups 3 to 5 photos per frame and cycles frames.

Controls:
  SPACE       - Replay convergence animation for current frame
  RIGHT / N   - Next frame
  LEFT / P    - Previous frame
  F           - Toggle fullscreen / windowed
  ESC / Q     - Quit
"""

import math
import random
import sys
from pathlib import Path

import numpy as np
import pygame
from PIL import Image, ImageOps

# ==========================
# CONFIGURATION
# ==========================
PHOTOS_DIR = Path(__file__).parent / "photos"
WINDOW_TITLE = "Our Moments ♥"

# ASCII_CHARS = " .:-=+*#%@!"
# ASCII_CHARS = " ·∙•●⣿"
# ASCII_CHARS = " .·-+♡♥❤"
# Subtle dots in shadows, "L O V E" in midtones & highlights
ASCII_CHARS = " .·:lLoOvVeE♥"

BG_COLOR = (18, 5, 13)
TEXT_COLOR = (255, 214, 224)

FPS = 60
CONVERGE_SECONDS = 2.6
HOLD_SECONDS = 4.0
TRANSITION_SECONDS = 0.8
LOOP_SLIDESHOW = True
START_FULLSCREEN = False

SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"}


def load_photo_meta(image_path: Path) -> dict | None:
    """Load image grayscale array (after EXIF rotation) and its natural aspect ratio."""
    try:
        with Image.open(image_path) as img:
            gray = ImageOps.exif_transpose(img).convert("L")
            w, h = gray.size
            return {"name": image_path.name, "img": gray, "ratio": w / max(1, h)}
    except Exception as exc:
        print(f"Skipping {image_path.name}: {exc}")
        return None


def group_photos_into_frames(photos: list[dict]) -> list[list[dict]]:
    """1 photo per frame when <= 10; 3 to 5 photos per frame when > 10."""
    n = len(photos)
    if n <= 10:
        return [[p] for p in photos]

    frames = []
    i = 0
    rem = n % 4
    if rem == 0:
        while i < n:
            frames.append(photos[i : i + 4])
            i += 4
    elif rem == 1:
        while i < n - 5:
            frames.append(photos[i : i + 4])
            i += 4
        frames.append(photos[i:n])
    elif rem == 2:
        while i < n - 6:
            frames.append(photos[i : i + 4])
            i += 4
        frames.append(photos[i : i + 3])
        frames.append(photos[i + 3 : n])
    else:
        while i < n - 3:
            frames.append(photos[i : i + 4])
            i += 4
        frames.append(photos[i:n])
    return frames


def get_row_splits(k: int, is_portrait: bool) -> list[list[int]]:
    if k == 1:
        return [[1]]
    if k == 2:
        return [[1, 1]] if is_portrait else [[2]]
    if k == 3:
        return [[1, 2], [2, 1]]
    if k == 4:
        return [[2, 2]]
    if k == 5:
        return [[2, 2, 1], [2, 3]] if is_portrait else [[2, 3], [3, 2]]
    return [[2, 2]]


def compute_frame_boxes(frame_photos: list[dict], width: int, height: int) -> list[dict]:
    pad_x = max(12, int(width * 0.015))
    pad_y = max(12, int(height * 0.015))
    gap = max(10, int(min(width, height) * 0.018))
    avail_w = max(100, width - pad_x * 2)
    avail_h = max(100, height - pad_y * 2)

    if len(frame_photos) == 1:
        r = frame_photos[0]["ratio"]
        box_w = avail_w
        box_h = box_w / r
        if box_h > avail_h:
            box_h = avail_h
            box_w = box_h * r
        return [
            {
                "photo": frame_photos[0],
                "x": (width - box_w) / 2,
                "y": (height - box_h) / 2,
                "w": box_w,
                "h": box_h,
            }
        ]

    best_boxes = []
    best_area = -1.0
    for split in get_row_splits(len(frame_photos), height > width):
        idx = 0
        rows = []
        for count in split:
            sl = frame_photos[idx : idx + count]
            idx += count
            ratio_sum = sum(p["ratio"] for p in sl)
            rows.append((sl, ratio_sum))

        total_gap_y = gap * (len(rows) - 1)
        total_h = total_gap_y
        metrics = []
        for sl, ratio_sum in rows:
            row_avail_w = max(40, avail_w - gap * (len(sl) - 1))
            row_h = row_avail_w / ratio_sum
            total_h += row_h
            metrics.append((sl, ratio_sum, row_h))

        scale = (avail_h - total_gap_y) / (total_h - total_gap_y) if total_h > avail_h else 1.0
        final_total_h = sum(m[2] * scale for m in metrics) + total_gap_y
        cur_y = (height - final_total_h) / 2

        boxes = []
        area = 0.0
        for sl, ratio_sum, row_h in metrics:
            h = row_h * scale
            row_w = ratio_sum * h + gap * (len(sl) - 1)
            cur_x = (width - row_w) / 2
            for p in sl:
                w = h * p["ratio"]
                area += w * h
                boxes.append({"photo": p, "x": cur_x, "y": cur_y, "w": w, "h": h})
                cur_x += w + gap
            cur_y += h + gap

        if area > best_area:
            best_area = area
            best_boxes = boxes

    return best_boxes


def build_frame_particles(
    frame_photos: list[dict],
    win_w: int,
    win_h: int,
    cell_w: int,
    cell_h: int,
) -> list[dict]:
    boxes = compute_frame_boxes(frame_photos, win_w, win_h)
    particles = []
    max_idx = len(ASCII_CHARS) - 1

    for box in boxes:
        cols = max(12, int(box["w"] // cell_w))
        rows = max(12, int(box["h"] // cell_h))
        resized = box["photo"]["img"].resize((cols, rows), Image.Resampling.LANCZOS)
        pixels = np.asarray(resized, dtype=np.float32)

        lo = float(np.percentile(pixels, 5))
        hi = float(np.percentile(pixels, 95))
        if hi - lo < 1e-5:
            hi = lo + 1.0

        norm = np.clip((pixels - lo) / (hi - lo), 0.0, 1.0)
        indices = np.round(norm * max_idx).astype(int)

        offset_x = box["x"] + (box["w"] - cols * cell_w) / 2
        offset_y = box["y"] + (box["h"] - rows * cell_h) / 2

        for r in range(rows):
            for c in range(cols):
                ch = ASCII_CHARS[indices[r, c]]
                if ch == " ":
                    continue
                particles.append(
                    {
                        "sx": random.uniform(0, win_w),
                        "sy": random.uniform(0, win_h),
                        "tx": offset_x + c * cell_w,
                        "ty": offset_y + r * cell_h,
                        "ch": ch,
                        "delay": random.uniform(0.0, 0.25),
                        "swirl": random.uniform(-1.15, 1.15),
                    }
                )
    return particles


def ease_out_cubic(t: float) -> float:
    return 1.0 - (1.0 - t) ** 3


def main() -> None:
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    photo_paths = sorted(
        p for p in PHOTOS_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    )
    photos = [m for p in photo_paths if (m := load_photo_meta(p)) is not None]

    if not photos:
        print(f"No readable photos found in: {PHOTOS_DIR}")
        sys.exit(1)

    random.shuffle(photos)
    frames = group_photos_into_frames(photos)
    print(f"Loaded {len(photos)} photo(s) into {len(frames)} frame(s).")

    pygame.init()
    info = pygame.display.Info()
    win_w = info.current_w if START_FULLSCREEN else max(960, info.current_w - 40)
    win_h = info.current_h if START_FULLSCREEN else max(600, info.current_h - 90)
    flags = pygame.FULLSCREEN if START_FULLSCREEN else pygame.RESIZABLE
    screen = pygame.display.set_mode((win_w, win_h), flags)
    pygame.display.set_caption(WINDOW_TITLE)
    clock = pygame.time.Clock()

    is_fullscreen = START_FULLSCREEN

    def setup_font_and_frame(idx: int):
        min_dim = min(win_w, win_h)
        base_size = min_dim // (86 if len(frames[idx]) > 1 else 72)
        font_size = max(8, min(14, base_size))
        cw = max(5, int(font_size * 0.62))
        ch = max(8, int(font_size * 1.15))
        font = pygame.font.SysFont("consolas,couriernew,monospace", font_size, bold=True)
        glyphs = {c: font.render(c, True, TEXT_COLOR) for c in ASCII_CHARS if c != " "}
        pts = build_frame_particles(frames[idx], win_w, win_h, cw, ch)
        return glyphs, pts

    current_idx = 0
    glyph_cache, particles = setup_font_and_frame(current_idx)
    elapsed = 0.0
    phase = "converge"

    running = True
    while running:
        dt = clock.tick(FPS) / 1000.0
        elapsed += dt

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
            elif event.type == pygame.VIDEORESIZE and not is_fullscreen:
                win_w, win_h = event.w, event.h
                screen = pygame.display.set_mode((win_w, win_h), pygame.RESIZABLE)
                glyph_cache, particles = setup_font_and_frame(current_idx)
            elif event.type == pygame.KEYDOWN:
                if event.key in (pygame.K_ESCAPE, pygame.K_q):
                    running = False
                elif event.key == pygame.K_SPACE:
                    glyph_cache, particles = setup_font_and_frame(current_idx)
                    elapsed, phase = 0.0, "converge"
                elif event.key in (pygame.K_RIGHT, pygame.K_n):
                    current_idx = (current_idx + 1) % len(frames)
                    glyph_cache, particles = setup_font_and_frame(current_idx)
                    elapsed, phase = 0.0, "converge"
                elif event.key in (pygame.K_LEFT, pygame.K_p):
                    current_idx = (current_idx - 1) % len(frames)
                    glyph_cache, particles = setup_font_and_frame(current_idx)
                    elapsed, phase = 0.0, "converge"
                elif event.key == pygame.K_f:
                    is_fullscreen = not is_fullscreen
                    if is_fullscreen:
                        win_w, win_h = info.current_w, info.current_h
                        screen = pygame.display.set_mode((win_w, win_h), pygame.FULLSCREEN)
                    else:
                        win_w, win_h = max(960, info.current_w - 40), max(600, info.current_h - 90)
                        screen = pygame.display.set_mode((win_w, win_h), pygame.RESIZABLE)
                    glyph_cache, particles = setup_font_and_frame(current_idx)

        screen.fill(BG_COLOR)

        if phase == "converge":
            for pt in particles:
                local_t = (elapsed - pt["delay"]) / max(0.1, CONVERGE_SECONDS - pt["delay"])
                local_t = max(0.0, min(1.0, local_t))
                eased = ease_out_cubic(local_t)
                rem = 1.0 - eased

                angle = pt["swirl"] * rem * math.pi
                dx = pt["tx"] - pt["sx"]
                dy = pt["ty"] - pt["sy"]
                rx = dx * math.cos(angle) - dy * math.sin(angle)
                ry = dx * math.sin(angle) + dy * math.cos(angle)
                screen.blit(glyph_cache[pt["ch"]], (pt["tx"] - rx * rem, pt["ty"] - ry * rem))

            if elapsed >= CONVERGE_SECONDS:
                phase, elapsed = "hold", 0.0

        elif phase == "hold":
            for pt in particles:
                screen.blit(glyph_cache[pt["ch"]], (pt["tx"], pt["ty"]))
            if len(frames) > 1 and elapsed >= HOLD_SECONDS:
                phase, elapsed = "scatter", 0.0

        elif phase == "scatter":
            t = min(1.0, elapsed / TRANSITION_SECONDS)
            eased = t * t
            for pt in particles:
                x = pt["tx"] + (pt["sx"] - pt["tx"]) * eased
                y = pt["ty"] + (pt["sy"] - pt["ty"]) * eased
                screen.blit(glyph_cache[pt["ch"]], (x, y))

            if elapsed >= TRANSITION_SECONDS:
                if current_idx + 1 < len(frames) or LOOP_SLIDESHOW:
                    current_idx = (current_idx + 1) % len(frames)
                    glyph_cache, particles = setup_font_and_frame(current_idx)
                    elapsed, phase = 0.0, "converge"
                else:
                    phase, elapsed = "hold", 0.0

        pygame.display.flip()

    pygame.quit()


if __name__ == "__main__":
    main()
