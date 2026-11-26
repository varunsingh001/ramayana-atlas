import { Container, Graphics, Text } from 'pixi.js';
import type { Point } from '../hex.ts';
import type { Character } from './content.ts';
import { FONT } from '../fonts.ts';

interface View {
  c: Container;
  carry: Graphics;
  base: Point;  // world position
  slot: Point;  // screen-pixel offset (keeps a party side by side at any zoom)
  lift: number; // >1 while airborne (leaps, flights)
}

/** A travelled path; airborne journeys (flight, leap) are drawn dashed. */
export interface Trail { pts: Point[]; dashed: boolean }

const SLOT_SPACING = 22;
const SLOT_LIFT = -22; // tokens sit just above the location pin

/** Screen-pixel slot offsets for n tokens standing at one place. */
export function slotOffsets(n: number): Point[] {
  return Array.from({ length: n }, (_, k) => ({ x: (k - (n - 1) / 2) * SLOT_SPACING, y: SLOT_LIFT }));
}

/**
 * Character tokens, their travel trails, and built structures (the Setu). World-space layer;
 * tokens and line widths keep a constant on-screen size. Call update(zoom) every frame.
 */
export class TokenLayer extends Container {
  private chars: Map<string, Character>;
  private views = new Map<string, View>();
  private trailG = new Graphics();
  private trails = new Map<string, Trail[]>();  // completed journeys per character
  private live = new Map<string, Trail>();      // journey in progress
  private bridges: Point[][] = [];
  private liveBridge: Point[] | null = null;
  private zoom = 1;
  private trailZoom = 0;
  private trailsDirty = true;

  constructor(chars: Map<string, Character>) {
    super();
    this.chars = chars;
    this.addChild(this.trailG);
  }

  private view(id: string): View {
    let v = this.views.get(id);
    if (!v) {
      const ch = this.chars.get(id)!;
      const color = parseInt((ch.color ?? '#888888').slice(1), 16);
      const c = new Container();
      // carried item: a small mountain with herbs (Sanjeevani)
      const carry = new Graphics()
        .poly([4, -9, 13, -27, 22, -9]).fill(0x6f6450).stroke({ width: 1.2, color: 0xffffff, alpha: 0.9 })
        .poly([10, -20, 13, -27, 16, -20]).fill(0xf4f7f9)
        .circle(9, -12, 2).fill(0x5fd35f).circle(16, -13, 2).fill(0x5fd35f).circle(13, -15, 1.6).fill(0x9cff7a);
      carry.visible = false;
      c.addChild(
        new Graphics().circle(1, 2, 11).fill({ color: 0x000000, alpha: 0.35 }),
        new Graphics().circle(0, 0, 10.5).fill(color).stroke({ width: 2, color: 0xffffff }),
        carry,
      );
      const t = new Text({
        text: ch.initial ?? ch.name[0], resolution: 3,
        style: { fill: 0xffffff, fontSize: (ch.initial ?? '').length > 1 ? 9 : 11, fontWeight: '700', fontFamily: FONT },
      });
      t.anchor.set(0.5);
      c.addChild(t);
      c.label = ch.name;
      v = { c, carry, base: { x: 0, y: 0 }, slot: { x: 0, y: 0 }, lift: 1 };
      this.views.set(id, v);
      this.addChild(c);
    }
    return v;
  }

  /** Show a token at a world position with a screen slot offset. lift > 1 draws it larger (airborne). */
  pose(id: string, base: Point, slot: Point, alpha = 1, lift = 1): void {
    const v = this.view(id);
    v.base = base;
    v.slot = slot;
    v.lift = lift;
    v.c.visible = alpha > 0;
    v.c.alpha = alpha;
    this.place(v);
  }

  hideAllExcept(ids: Set<string>): void {
    for (const [id, v] of this.views) if (!ids.has(id)) v.c.visible = false;
  }

  setCarry(id: string | null): void {
    for (const [vid, v] of this.views) v.carry.visible = vid === id;
  }

  setTrails(trails: Map<string, Trail[]>, bridges: Point[][]): void {
    this.trails = trails;
    this.bridges = bridges;
    this.live.clear();
    this.liveBridge = null;
    this.trailsDirty = true;
  }

  setLive(id: string, pts: Point[] | null, dashed = false): void {
    if (pts) this.live.set(id, { pts, dashed });
    else this.live.delete(id);
    this.trailsDirty = true;
  }

  setLiveBridge(pts: Point[] | null): void {
    this.liveBridge = pts;
    this.trailsDirty = true;
  }

  update(zoom: number): void {
    if (zoom !== this.zoom) {
      this.zoom = zoom;
      for (const v of this.views.values()) this.place(v);
    }
    if (this.trailsDirty || Math.abs(zoom / (this.trailZoom || zoom) - 1) > 0.05) this.drawTrails();
  }

  private place(v: View): void {
    const z = this.zoom;
    v.c.scale.set(v.lift / z);
    v.c.position.set(v.base.x + v.slot.x / z, v.base.y + (v.slot.y - (v.lift - 1) * 30) / z);
  }

  private drawTrails(): void {
    this.trailsDirty = false;
    this.trailZoom = this.zoom;
    const g = this.trailG.clear();
    const px = 1 / this.zoom;

    // built structures first (under the trails): a stone causeway
    const bridges = this.liveBridge ? [...this.bridges, this.liveBridge] : this.bridges;
    if (bridges.length) {
      for (const b of bridges) polyline(g, b);
      g.stroke({ width: 8 * px, color: 0x5b4426, alpha: 0.9, cap: 'round', join: 'round' });
      for (const b of bridges) polyline(g, b);
      g.stroke({ width: 5.5 * px, color: 0xb08d57, cap: 'round', join: 'round' });
      for (const b of bridges) dashed(g, b, 3 * px, 3 * px);
      g.stroke({ width: 5.5 * px, color: 0xd9bd85, cap: 'butt' });
    }

    // draw Rama last so the main journey sits on top
    const ids = [...new Set([...this.trails.keys(), ...this.live.keys()])].sort((a, b) => (a === 'rama' ? 1 : b === 'rama' ? -1 : 0));
    for (const id of ids) {
      const color = parseInt((this.chars.get(id)?.color ?? '#888888').slice(1), 16);
      const lines = [...(this.trails.get(id) ?? [])];
      const live = this.live.get(id);
      if (live) lines.push(live);
      for (const line of lines) {
        if (line.pts.length < 2) continue;
        if (line.dashed) dashed(g, line.pts, 7 * px, 5 * px);
        else polyline(g, line.pts);
      }
      g.stroke({ width: (id === 'rama' ? 3.2 : 2.4) * px, color, alpha: 0.8, cap: 'round', join: 'round' });
    }
  }
}

function polyline(g: Graphics, pts: Point[]): void {
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
}

/** Dashed polyline: dash/gap lengths in world units. */
function dashed(g: Graphics, pts: Point[], dash: number, gap: number): void {
  let draw = true, left = dash;
  for (let i = 1; i < pts.length; i++) {
    let ax = pts[i - 1].x, ay = pts[i - 1].y;
    const bx = pts[i].x, by = pts[i].y;
    let seg = Math.hypot(bx - ax, by - ay);
    if (draw) g.moveTo(ax, ay);
    while (seg > 0) {
      const step = Math.min(left, seg);
      const u = step / seg;
      const nx = ax + (bx - ax) * u, ny = ay + (by - ay) * u;
      if (draw) g.lineTo(nx, ny);
      ax = nx; ay = ny; seg -= step; left -= step;
      if (left <= 1e-6) {
        draw = !draw;
        left = draw ? dash : gap;
        if (draw) g.moveTo(ax, ay);
      }
    }
  }
}
