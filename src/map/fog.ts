import { Sprite, Texture } from 'pixi.js';
import { COLS, ROWS, HEX_ROW_H, HEX_W, axialToOffset, inBounds, pixelToAxial, tileIndex, type Point } from '../hex.ts';

const FOG_RGB = [10, 28, 46];
const FOG_ALPHA = 0.8;

/**
 * Fog of war: one canvas pixel per tile, stretched over the world with linear filtering,
 * so revealed areas get soft edges for free. vis[i] = 0 (hidden) .. 255 (fully revealed).
 */
export class Fog extends Sprite {
  private vis = new Uint8Array(COLS * ROWS);
  private ctx: CanvasRenderingContext2D;
  private img: ImageData;
  private dirty = true;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = COLS;
    canvas.height = ROWS;
    super(Texture.from(canvas));
    this.ctx = canvas.getContext('2d')!;
    this.img = this.ctx.createImageData(COLS, ROWS);
    // pixel (col,row) covers the tile centred at (col*HEX_W, row*HEX_ROW_H); odd-row half shift is hidden by smoothing
    this.position.set(-HEX_W / 2, -HEX_ROW_H / 2);
    this.width = COLS * HEX_W;
    this.height = ROWS * HEX_ROW_H;
    this.eventMode = 'none';
  }

  clear(): void {
    this.vis.fill(0);
    this.dirty = true;
  }

  /** Reveal a disc of hex radius r around a world point (full inside, soft rim). */
  reveal(p: Point, r: number): void {
    const c = pixelToAxial(p.x, p.y);
    for (let dq = -r; dq <= r; dq++) {
      for (let dr = Math.max(-r, -dq - r); dr <= Math.min(r, -dq + r); dr++) {
        const o = axialToOffset({ q: c.q + dq, r: c.r + dr });
        if (!inBounds(o)) continue;
        const d = (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
        const v = d < r ? 255 : 150;
        const i = tileIndex(o);
        if (this.vis[i] < v) { this.vis[i] = v; this.dirty = true; }
      }
    }
  }

  /** Reveal along a polyline, stamping once per tile crossed. */
  revealAlong(pts: Point[], r: number): void {
    let last = -1;
    for (const p of pts) {
      const o = axialToOffset(pixelToAxial(p.x, p.y));
      if (!inBounds(o)) continue;
      const i = tileIndex(o);
      if (i === last) continue;
      last = i;
      this.reveal(p, r);
    }
  }

  /** Push changes to the GPU texture (cheap; call once per frame at most). */
  commit(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const d = this.img.data;
    for (let i = 0; i < this.vis.length; i++) {
      const o = i * 4;
      d[o] = FOG_RGB[0]; d[o + 1] = FOG_RGB[1]; d[o + 2] = FOG_RGB[2];
      d[o + 3] = Math.round(255 * FOG_ALPHA * (1 - this.vis[i] / 255));
    }
    this.ctx.putImageData(this.img, 0, 0);
    this.texture.source.update();
  }
}
