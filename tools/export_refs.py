# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""Export full-resolution character reference images for image-generation prompts.

Run:  uv run tools/export_refs.py [art/raw/sheet.jpg]
Out:  art/refs/<id>.png: each character from the sheet, background removed, centred on white,
      at full source resolution (much better as an AI reference than the small map sprites).
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cut_sprites import ORDER, despill, key_alpha, runs  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "art" / "refs"


def main() -> None:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "art" / "raw" / "sheet.jpg"
    img = np.asarray(Image.open(src).convert("RGB"))
    alpha = key_alpha(img)
    rgb = despill(img, alpha)
    solid = alpha > 0.5
    h = img.shape[0]
    bands = runs(solid.sum(axis=1) > 3, min_gap=h // 60, min_len=h // 8)
    OUT.mkdir(parents=True, exist_ok=True)
    for (y0, y1), ids in zip(bands, ORDER):
        cols = runs(solid[y0:y1].sum(axis=0) > 2, min_gap=40, min_len=40)
        for (x0, x1), cid in zip(cols, ids):
            ys = np.flatnonzero(solid[y0:y1, x0:x1].any(axis=1))
            a, b = y0 + ys[0], y0 + ys[-1] + 1
            fig = Image.fromarray(np.dstack([rgb[a:b, x0:x1], (alpha[a:b, x0:x1] * 255).astype(np.uint8)]), "RGBA")
            side = int(max(fig.width, fig.height) * 1.15)
            canvas = Image.new("RGB", (side, side), (255, 255, 255))
            canvas.paste(fig, ((side - fig.width) // 2, (side - fig.height) // 2), fig)
            canvas.save(OUT / f"{cid}.png", optimize=True)
            print(f"{cid:12s} {side}x{side}")


if __name__ == "__main__":
    main()
