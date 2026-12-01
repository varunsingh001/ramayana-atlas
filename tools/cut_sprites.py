# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""Cut character sprites out of magenta-background sheets or single-character renders.

Run:  uv run tools/cut_sprites.py [art/raw/sheet.jpg]
Out:  public/sprites/<id>.png  (+ public/sprites/sprites.json with sizes)

By default, uses the modern v2 assets in art/raw/ (sheet-v2-a.jpg, sheet-v2-b.jpg,
shatrughna-v2.jpg, pushpaka-v2.jpg) if present; otherwise falls back to sheet.jpg (4x2).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "art" / "raw"
OUT = ROOT / "public" / "sprites"
ORDER_4X2 = [["rama", "sita", "lakshmana", "bharata"], ["vishvamitra", "hanuman", "sugriva", "ravana"]]
ORDER_V2_A = [["rama", "sita"], ["lakshmana", "hanuman"]]
ORDER_V2_B = [["bharata", "vishvamitra"], ["sugriva", "ravana"]]
TARGET_H = 220  # px height of the tallest figure in the exported PNGs (~3.2x on-screen size)


def magentaness(rgb: np.ndarray) -> np.ndarray:
    r, g, b = (rgb[..., i].astype(np.float32) for i in range(3))
    return np.minimum(r, b) - g


def key_alpha(rgb: np.ndarray) -> np.ndarray:
    """Alpha from 'magenta-ness' = min(R,B) - G with border-measured thresholds and a blue guard
    so dark crimson/maroon garments never develop translucent holes."""
    m = magentaness(rgb)
    border = np.concatenate([m[:8].ravel(), m[-8:].ravel(), m[:, :8].ravel(), m[:, -8:].ravel()])
    bg = float(np.percentile(border, 5))
    hi = bg - 25.0   # at/above: fully transparent background
    lo = 55.0        # below: fully opaque figure (strips pink anti-aliased halo cleanly)
    if bg < 110:
        raise SystemExit(f"background is not magenta enough to key (score {bg:.0f}); regenerate on #FF00FF")
    alpha = np.clip((hi - m) / max(1.0, hi - lo), 0.0, 1.0)
    # Tighten outer faint fringe to avoid JPEG halo
    alpha = np.clip((alpha - 0.10) / 0.90, 0.0, 1.0)
    # Protect crimson/maroon clothing (low blue channel) inside the figure, not on outer silhouette edges
    deep_interior = np.asarray(Image.fromarray((alpha > 0.7).astype(np.uint8) * 255).filter(ImageFilter.MinFilter(9))) > 0
    min_rb = np.minimum(rgb[..., 0], rgb[..., 2]).astype(np.float32)
    interior_protect = np.clip((95.0 - min_rb) / 25.0, 0.0, 1.0) * deep_interior
    return np.maximum(alpha, interior_protect)


def despill(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Remove the magenta fringe on edge pixels (only near transparent areas, so red saris stay red)."""
    near_edge = np.asarray(Image.fromarray((alpha < 0.99).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(13))) > 0
    out = rgb.astype(np.float32)
    r, g, b = out[..., 0], out[..., 1], out[..., 2]
    spill = np.clip(np.minimum(r, b) - g, 0, None) * near_edge
    out[..., 0] = r - spill * 1.05
    out[..., 2] = b - spill * 1.05
    return np.clip(out, 0, 255).astype(np.uint8)


def runs(profile: np.ndarray, min_gap: int, min_len: int) -> list[tuple[int, int]]:
    """Contiguous index ranges where profile > 0, merging gaps smaller than min_gap."""
    idx = np.flatnonzero(profile > 0)
    if not len(idx):
        return []
    out, start, prev = [], idx[0], idx[0]
    for i in idx[1:]:
        if i - prev > min_gap:
            out.append((start, prev + 1))
            start = i
        prev = i
    out.append((start, prev + 1))
    return [r for r in out if r[1] - r[0] >= min_len]


def extract_sheet(path: Path, order: list[list[str]]) -> dict[str, Image.Image]:
    img = np.asarray(Image.open(path).convert("RGB"))
    alpha = key_alpha(img)
    rgb = despill(img, alpha)
    solid = alpha > 0.5
    h = img.shape[0]
    bands = runs(solid.sum(axis=1) > 3, min_gap=h // 60, min_len=h // 8)
    if len(bands) != len(order):
        raise SystemExit(f"{path.name}: expected {len(order)} rows of figures, found {len(bands)}: {bands}")

    rgba = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
    pad = 4
    out: dict[str, Image.Image] = {}
    for (y0, y1), ids in zip(bands, order):
        cols = runs(solid[y0:y1].sum(axis=0) > 2, min_gap=40, min_len=40)
        if len(cols) != len(ids):
            raise SystemExit(f"{path.name} row {ids}: expected {len(ids)} figures, found {len(cols)}: {cols}")
        for (x0, x1), cid in zip(cols, ids):
            ys = np.flatnonzero(solid[y0:y1, x0:x1].any(axis=1))
            a, b = max(0, y0 + ys[0] - pad), y0 + ys[-1] + 1 + pad
            out[cid] = Image.fromarray(rgba[a:b, max(0, x0 - pad):x1 + pad], "RGBA")
    return out


def extract_single(path: Path) -> Image.Image:
    img = np.asarray(Image.open(path).convert("RGB"))
    alpha = key_alpha(img)
    rgb = despill(img, alpha)
    solid = alpha > 0.5
    ys, xs = np.nonzero(solid)
    pad = 4
    rgba = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
    return Image.fromarray(
        rgba[max(0, ys.min() - pad):ys.max() + 1 + pad, max(0, xs.min() - pad):xs.max() + 1 + pad],
        "RGBA",
    )


def save_scaled(cid: str, crop: Image.Image, scale: float, meta: dict[str, dict[str, int]]) -> None:
    w, hh = round(crop.width * scale), round(crop.height * scale)
    resized = crop.resize((w, hh), Image.LANCZOS)
    resized.save(OUT / f"{cid}.png", optimize=True)
    meta[cid] = {"w": w, "h": hh}
    print(f"{cid:12s} {w}x{hh}  ({(OUT / f'{cid}.png').stat().st_size // 1024} KB)")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    meta: dict[str, dict[str, int]] = {}
    crops: dict[str, Image.Image] = {}

    if len(sys.argv) > 1:
        crops.update(extract_sheet(Path(sys.argv[1]), ORDER_4X2))
        ref_h = max(c.height for c in crops.values())
    elif (RAW / "sheet-v2-a.jpg").exists() and (RAW / "sheet-v2-b.jpg").exists():
        crops.update(extract_sheet(RAW / "sheet-v2-a.jpg", ORDER_V2_A))
        crops.update(extract_sheet(RAW / "sheet-v2-b.jpg", ORDER_V2_B))
        # Share one scale across both 2x2 sheets (normalize to tallest figure across sheets)
        ref_h = max(c.height for c in crops.values())
    else:
        crops.update(extract_sheet(RAW / "sheet.jpg", ORDER_4X2))
        ref_h = max(c.height for c in crops.values())

    scale = TARGET_H / ref_h
    for cid, crop in crops.items():
        save_scaled(cid, crop, scale, meta)

    # Single-character extras scaled to match Rama/Lakshmana height
    shatru_path = next((p for p in [RAW / "shatrughna-v2.jpg", RAW / "shatrughna-v2.png"] if p.exists()), None)
    if shatru_path:
        scrop = extract_single(shatru_path)
        ref_archer_h = crops["lakshmana"].height * scale if "lakshmana" in crops else TARGET_H
        save_scaled("shatrughna", scrop, ref_archer_h / scrop.height, meta)

    # Pushpaka Vimana (scaled by width)
    pushpaka_path = next(
        (p for p in [RAW / "pushpaka-v2.jpg", RAW / "pushpaka-v2.png", RAW / "pushpaka.jpg", RAW / "pushpaka.png"] if p.exists()),
        None,
    )
    if pushpaka_path:
        pcrop = extract_single(pushpaka_path)
        save_scaled("pushpaka", pcrop, 240 / pcrop.width, meta)

    (OUT / "sprites.json").write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
