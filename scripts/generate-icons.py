#!/usr/bin/env python3
"""Generate the Keep Notes icon set from the source artwork in assets/icon-source.png.

Writes public/icons/icon{size}.png for the extension (16, 32, 48, 128), copies of the
sizes the website uses, and larger sizes (64, 256, 512) to assets/icons for store listings.
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "icon-source.png"
EXTENSION_SIZES = (16, 32, 48, 128)
WEBSITE_SIZES = (32, 48, 128)
STORE_SIZES = (64, 256, 512)
TARGETS = (
    (ROOT / "public" / "icons", EXTENSION_SIZES),
    (ROOT / "website" / "public" / "icons", WEBSITE_SIZES),
    (ROOT / "assets" / "icons", STORE_SIZES),
)

WHITE_THRESHOLD = 247


def cut_out_background(img):
    """Make the white page around the rounded tile transparent and crop to the tile."""
    r, g, b = img.split()
    darkest = ImageChops.darker(ImageChops.darker(r, g), b)
    regions = darkest.point(lambda v: 255 if v >= WHITE_THRESHOLD else 0)
    # Flood only the outer white so white highlights inside the art stay opaque.
    for corner in ((0, 0), (img.width - 1, 0), (0, img.height - 1), (img.width - 1, img.height - 1)):
        if regions.getpixel(corner) == 255:
            ImageDraw.floodfill(regions, corner, 128)
    mask = regions.point(lambda v: 0 if v == 128 else 255)
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))

    tile = img.convert("RGBA")
    tile.putalpha(mask)
    left, top, right, bottom = mask.getbbox()
    side = max(right - left, bottom - top)
    square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    square.paste(tile.crop((left, top, right, bottom)), ((side - (right - left)) // 2, (side - (bottom - top)) // 2))
    return square


def main():
    source = Image.open(SOURCE).convert("RGB")
    full = cut_out_background(source)
    for out, sizes in TARGETS:
        out.mkdir(parents=True, exist_ok=True)
        for size in sizes:
            full.resize((size, size), Image.LANCZOS).save(out / f"icon{size}.png", optimize=True)
    print("Wrote icons for 16, 32, 48, 128 (extension) and 64, 256, 512 (assets/icons)")


if __name__ == "__main__":
    main()
