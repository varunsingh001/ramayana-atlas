import type { Container } from 'pixi.js';

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 4;

/** Pan (drag) + zoom (wheel / pinch) for a world container rendered on `canvas`. */
export class Camera {
  private pointers = new Map<number, { x: number; y: number }>();
  private pinchDist = 0;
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

  /** Screen (canvas CSS px) → world coordinates. */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.world.x) / this.zoom, y: (sy - this.world.y) / this.zoom };
  }

  /** Centre the view on a world point at the given zoom. */
  centerOn(wx: number, wy: number, zoom = this.zoom): void {
    const z = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
    this.world.scale.set(z);
    this.world.position.set(this.canvas.clientWidth / 2 - wx * z, this.canvas.clientHeight / 2 - wy * z);
  }

  /** Zoom so a world rectangle fits the viewport. */
  fit(w: number, h: number, pad = 0.95): void {
    const z = Math.min(this.canvas.clientWidth / w, this.canvas.clientHeight / h) * pad;
    this.centerOn(w / 2, h / 2, z);
  }

  private zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.toWorld(sx, sy);
    const z = clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    this.world.scale.set(z);
    this.world.position.set(sx - before.x * z, sy - before.y * z);
  }

  private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.local(e));
    if (this.pointers.size === 2) this.pinchDist = this.currentPinch().dist;
  };

  private onMove = (e: PointerEvent): void => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const p = this.local(e);
    if (this.pointers.size === 1) {
      this.world.x += p.x - prev.x;
      this.world.y += p.y - prev.y;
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
