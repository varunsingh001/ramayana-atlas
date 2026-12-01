import type { Container } from 'pixi.js';
import { WORLD_H, WORLD_W } from './hex.ts';
import { tween, type Tween } from './anim.ts';

const MAX_ZOOM = 4;
// Keep the centre of the visible viewport within India + Sri Lanka's bounding box so the map never pans off-screen.
const BOUNDS = { minX: 150, maxX: WORLD_W - 100, minY: 80, maxY: WORLD_H - 80 };

/**
 * Pan (drag) + zoom (wheel / pinch) for a world container rendered on `canvas`, plus animated framing.
 * `insets` reserve screen space (e.g. under the story card) so framing centres in the visible area.
 */
export interface Insets { top: number; right: number; bottom: number; left?: number }

export class Camera {
  insets: Insets = { top: 0, right: 0, bottom: 0 };
  /** Temporarily overrides `insets` (the landing page holds it while the map is its backdrop). */
  lockedInsets: Insets | null = null;
  /** True if the current/last pointer gesture moved the map (so it was a drag, not a click). */
  dragged = false;
  private downAt = { x: 0, y: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private pinchDist = 0;
  private anim: Tween | null = null;
  private world: Container;
  private canvas: HTMLCanvasElement;

  constructor(world: Container, canvas: HTMLCanvasElement) {
    this.world = world;
    this.canvas = canvas;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  get zoom(): number { return this.world.scale.x; }
  private get ins(): Insets { return this.lockedInsets ?? this.insets; }
  private get viewW(): number { return Math.max(100, this.canvas.clientWidth - (this.ins.left ?? 0) - this.ins.right); }
  private get viewH(): number { return Math.max(100, this.canvas.clientHeight - this.ins.top - this.ins.bottom); }
  private get midX(): number { return (this.ins.left ?? 0) + this.viewW / 2; }
  private get midY(): number { return this.ins.top + this.viewH / 2; }
  /** Minimum zoom: never shrink the map smaller than ~85% of the "fit India + Lanka in view" scale. */
  private get minZoom(): number { return Math.max(0.08, Math.min(this.viewW / WORLD_W, this.viewH / WORLD_H) * 0.85); }

  /** World → screen (canvas CSS px). */
  toScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: this.world.x + wx * this.zoom, y: this.world.y + wy * this.zoom };
  }

  /** Screen (canvas CSS px) → world coordinates. */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.world.x) / this.zoom, y: (sy - this.world.y) / this.zoom };
  }

  /** Centre the visible area on a world point at the given zoom. */
  centerOn(wx: number, wy: number, zoom = this.zoom): void {
    const z = clamp(zoom, this.minZoom, MAX_ZOOM);
    const cx = clamp(wx, BOUNDS.minX, BOUNDS.maxX);
    const cy = clamp(wy, BOUNDS.minY, BOUNDS.maxY);
    this.world.scale.set(z);
    this.world.position.set(this.midX - cx * z, this.midY - cy * z);
  }

  /** Zoom so a world rectangle (origin 0,0) fits the visible area. */
  fit(w: number, h: number, pad = 0.95): void {
    this.stop();
    this.centerOn(w / 2, h / 2, Math.min(this.viewW / w, this.viewH / h) * pad);
  }

  /** Animate so the world rect [x0,y0]-[x1,y1] fills the visible area. Resolves when done or interrupted. */
  flyToRect(x0: number, y0: number, x1: number, y1: number, ms = 900, minZoom = 0.4, maxZoom = 2): Promise<void> {
    this.stop();
    const z1 = clamp(Math.min(this.viewW / Math.max(1, x1 - x0), this.viewH / Math.max(1, y1 - y0)), Math.max(minZoom, this.minZoom), Math.min(maxZoom, MAX_ZOOM));
    const c1 = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const z0 = this.zoom;
    const c0 = this.toWorld(this.midX, this.midY);
    this.anim = tween(ms, t => {
      const z = z0 * Math.pow(z1 / z0, t);
      this.centerOn(c0.x + (c1.x - c0.x) * t, c0.y + (c1.y - c0.y) * t, z);
    });
    return this.anim.done;
  }

  /** Animated zoom about the centre of the visible area. */
  zoomBy(factor: number, ms = 250): Promise<void> {
    this.stop();
    const c = this.toWorld(this.midX, this.midY);
    const z0 = this.zoom, z1 = clamp(z0 * factor, this.minZoom, MAX_ZOOM);
    this.anim = tween(ms, t => this.centerOn(c.x, c.y, z0 * Math.pow(z1 / z0, t)));
    return this.anim.done;
  }

  stop(): void {
    this.anim?.cancel();
    this.anim = null;
  }

  private clampView(): void {
    const c = this.toWorld(this.midX, this.midY);
    const cx = clamp(c.x, BOUNDS.minX, BOUNDS.maxX);
    const cy = clamp(c.y, BOUNDS.minY, BOUNDS.maxY);
    if (cx !== c.x || cy !== c.y) {
      this.world.position.set(this.midX - cx * this.zoom, this.midY - cy * this.zoom);
    }
  }

  private zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.toWorld(sx, sy);
    const z = clamp(this.zoom * factor, this.minZoom, MAX_ZOOM);
    this.world.scale.set(z);
    this.world.position.set(sx - before.x * z, sy - before.y * z);
    this.clampView();
  }

  private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown = (e: PointerEvent): void => {
    this.stop();
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.local(e));
    if (this.pointers.size === 1) { this.dragged = false; this.downAt = this.local(e); }
    else this.dragged = true; // multi-touch is never a click
    if (this.pointers.size === 2) this.pinchDist = this.currentPinch().dist;
  };

  private onMove = (e: PointerEvent): void => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const p = this.local(e);
    if (Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) > 6) this.dragged = true;
    if (this.pointers.size === 1) {
      this.world.x += p.x - prev.x;
      this.world.y += p.y - prev.y;
      this.clampView();
      this.pointers.set(e.pointerId, p);
    } else if (this.pointers.size === 2) {
      this.pointers.set(e.pointerId, p);
      const { dist, cx, cy } = this.currentPinch();
      if (this.pinchDist > 0) this.zoomAt(cx, cy, dist / this.pinchDist);
      this.pinchDist = dist;
    }
  };

  private onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.pinchDist = 0;
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.stop();
    const { x, y } = this.local(e);
    this.zoomAt(x, y, Math.exp(-e.deltaY * 0.0015));
  };

  private currentPinch(): { dist: number; cx: number; cy: number } {
    const [a, b] = [...this.pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
