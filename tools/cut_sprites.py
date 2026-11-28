# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""Cut character sprites out of a magenta-background sheet.

Run:  uv run tools/cut_sprites.py [art/raw/sheet.jpg]
Out:  public/sprites/<id>.png  (+ public/sprites/sprites.json with sizes)

The sheet is a 4 x 2 grid (see art/character-prompts.md). Figures are found by projecting the
foreground mask, so cells don't have to be exactly even. All sprites share ONE scale so relative
heights are preserved.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "sprites"
ORDER = [["rama", "sita", "lakshmana", "bharata"], ["vishvamitra", "hanuman", "sugriva", "ravana"]]
TARGET_H = 168  # px height of the tallest figure in the exported PNGs (~2.8x on-screen size)


def magentaness(rgb: np.ndarray) -> np.ndarray:
    r, g, b = (rgb[..., i].astype(np.float32) for i in range(3))
    return np.minimum(r, b) - g


def key_alpha(rgb: np.ndarray) -> np.ndarray:
    """Alpha from 'magenta-ness' = min(R,B) - G, with thresholds measured from the sheet's border
    (generators don't always produce pure #FF00FF: one sheet came out ≈ #DD17B1)."""
    m = magentaness(rgb)
    border = np.concatenate([m[:8].ravel(), m[-8:].ravel(), m[:, :8].ravel(), m[:, -8:].ravel()])
    bg = float(np.percentile(border, 5))
    hi = bg - 10.0   # at/above: fully transparent background
    lo = hi - 70.0   # below: fully opaque figure
    if lo < 30:
        raise SystemExit(f"background is not magenta enough to key (score {bg:.0f}); regenerate on #FF00FF")
    print(f"background magenta score ≈ {bg:.0f}; keying {lo:.0f}..{hi:.0f}")
    return np.clip((hi - m) / (hi - lo), 0.0, 1.0)


def despill(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Remove the magenta fringe on edge pixels (only near transparent areas, so red saris stay red)."""
    near_edge = np.asarray(Image.fromarray((alpha < 0.98).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))) > 0
    out = rgb.astype(np.float32)
    r, g, b = out[..., 0], out[..., 1], out[..., 2]
    spill = np.clip(np.minimum(r, b) - g, 0, None) * near_edge
    out[..., 0] = r - spill * 0.85
    out[..., 2] = b - spill * 0.85
    return np.clip(out, 0, 255).astype(np.uint8)


def runs(profile: np.ndarray, min_gap: int, min_len: int) -> list[tuple[int, int]]:
    """Contiguous index ranges where profile > 0, merging gaps smaller than min_gap."""
    idx = np.flatnonzero(profile > 0)
    if not len(idx):
        return []
    out, start, prev = [], idx[0], idx[0]
    for i in idx[1:]:
        if i - prev > min_gap:
            out.append((start, prev + 1)); start = i
        prev = i
    out.append((start, prev + 1))
    return [r for r in out if r[1] - r[0] >= min_len]


def main() -> None:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "art" / "raw" / "sheet.jpg"
    img = np.asarray(Image.open(src).convert("RGB"))
    alpha = key_alpha(img)
    rgb = despill(img, alpha)
    solid = alpha > 0.5

    h = img.shape[0]
    bands = runs(solid.sum(axis=1) > 3, min_gap=h // 60, min_len=h // 8)
    if len(bands) != 2:
        raise SystemExit(f"expected 2 rows of figures, found {len(bands)}: {bands}")

    boxes: dict[str, tuple[int, int, int, int]] = {}
    for (y0, y1), ids in zip(bands, ORDER):
        cols = runs(solid[y0:y1].sum(axis=0) > 2, min_gap=40, min_len=40)
        if len(cols) != len(ids):
            raise SystemExit(f"row {ids}: expected {len(ids)} figures, found {len(cols)}: {cols}")
        for (x0, x1), cid in zip(cols, ids):
            ys = np.flatnonzero(solid[y0:y1, x0:x1].any(axis=1))
            boxes[cid] = (x0, y0 + ys[0], x1, y0 + ys[-1] + 1)

    scale = TARGET_H / max(b[3] - b[1] for b in boxes.values())
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {}
    pad = 4
    rgba = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
    for cid, (x0, y0, x1, y1) in boxes.items():
        crop = Image.fromarray(rgba[max(0, y0 - pad):y1 + pad, max(0, x0 - pad):x1 + pad], "RGBA")
        w, hh = round(crop.width * scale), round(crop.height * scale)
        crop = crop.resize((w, hh), Image.LANCZOS)
        crop.save(OUT / f"{cid}.png", optimize=True)
        meta[cid] = {"w": w, "h": hh}
        print(f"{cid:12s} {w}x{hh}  ({(OUT / f'{cid}.png').stat().st_size // 1024} KB)")

    # Optional single-sprite extras on #FF00FF (e.g. Pushpaka Vimana)
    extras = [("pushpaka", 220)]
    for cid, target_w in extras:
        epath = ROOT / "art" / "raw" / f"{cid}.jpg"
        if not epath.exists():
            epath = ROOT / "art" / "raw" / f"{cid}.png"
        if not epath.exists():
            continue
        eimg = np.asarray(Image.open(epath).convert("RGB"))
        ea = key_alpha(eimg)
        ergb = despill(eimg, ea)
        esolid = ea > 0.5
        ys, xs = np.nonzero(esolid)
        ergba = np.dstack([ergb, (ea * 255).astype(np.uint8)])
        crop = Image.fromarray(ergba[max(0, ys.min() - pad):ys.max() + 1 + pad, max(0, xs.min() - pad):xs.max() + 1 + pad], "RGBA")
        s = target_w / crop.width
        w, hh = round(crop.width * s), round(crop.height * s)
        crop = crop.resize((w, hh), Image.LANCZOS)
        crop.save(OUT / f"{cid}.png", optimize=True)
        meta[cid] = {"w": w, "h": hh}
        print(f"{cid:12s} {w}x{hh}  ({(OUT / f'{cid}.png').stat().st_size // 1024} KB)")

    (OUT / "sprites.json").write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
