import { Container, Graphics, Text } from 'pixi.js';
import type { Point } from '../hex.ts';
import type { Character } from './content.ts';
import { FONT } from '../fonts.ts';

interface View {
  c: Container;
  base: Point;  // world position
  slot: Point;  // screen-pixel offset (keeps a party side by side at any zoom)
}

const SLOT_SPACING = 22;
const SLOT_LIFT = -22; // tokens sit just above the location pin

/** Screen-pixel slot offsets for n tokens standing at one place. */
export function slotOffsets(n: number): Point[] {
  return Array.from({ length: n }, (_, k) => ({ x: (k - (n - 1) / 2) * SLOT_SPACING, y: SLOT_LIFT }));
}

/**
 * Character tokens and their travel trails. World-space layer; tokens keep a constant on-screen size.
 * Call update(zoom) every frame.
 */
export class TokenLayer extends Container {
  private chars: Map<string, Character>;
  private views = new Map<string, View>();
  private trailG = new Graphics();
  private trails = new Map<string, Point[][]>(); // completed journeys per character
  private live = new Map<string, Point[]>();     // journey in progress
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
      c.addChild(
        new Graphics().circle(1, 2, 11).fill({ color: 0x000000, alpha: 0.35 }),
        new Graphics().circle(0, 0, 10.5).fill(color).stroke({ width: 2, color: 0xffffff }),
      );
      const t = new Text({
        text: ch.initial ?? ch.name[0], resolution: 3,
        style: { fill: 0xffffff, fontSize: (ch.initial ?? '').length > 1 ? 9 : 11, fontWeight: '700', fontFamily: FONT },
      });
      t.anchor.set(0.5);
      c.addChild(t);
      c.label = ch.name;
      v = { c, base: { x: 0, y: 0 }, slot: { x: 0, y: 0 } };
      this.views.set(id, v);
      this.addChild(c);
    }
    return v;
  }

  /** Show a token at a world position with a screen slot offset. */
  pose(id: string, base: Point, slot: Point, alpha = 1): void {
    const v = this.view(id);
    v.base = base;
    v.slot = slot;
    v.c.visible = alpha > 0;
    v.c.alpha = alpha;
    this.place(v);
  }

  hide(id: string): void {
    const v = this.views.get(id);
    if (v) v.c.visible = false;
  }

  hideAllExcept(ids: Set<string>): void {
    for (const [id, v] of this.views) if (!ids.has(id)) v.c.visible = false;
  }

  setTrails(trails: Map<string, Point[][]>): void {
    this.trails = trails;
    this.live.clear();
    this.trailsDirty = true;
  }

  setLive(id: string, pts: Point[] | null): void {
    if (pts) this.live.set(id, pts);
    else this.live.delete(id);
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
    v.c.scale.set(1 / z);
    v.c.position.set(v.base.x + v.slot.x / z, v.base.y + v.slot.y / z);
  }

  private drawTrails(): void {
    this.trailsDirty = false;
    this.trailZoom = this.zoom;
    const g = this.trailG.clear();
    const px = 1 / this.zoom;
    // draw Rama last so the main journey sits on top
    const ids = [...new Set([...this.trails.keys(), ...this.live.keys()])].sort((a, b) => (a === 'rama' ? 1 : b === 'rama' ? -1 : 0));
    for (const id of ids) {
      const color = parseInt((this.chars.get(id)?.color ?? '#888888').slice(1), 16);
      const lines = [...(this.trails.get(id) ?? [])];
      const live = this.live.get(id);
      if (live) lines.push(live);
      for (const line of lines) {
        if (line.length < 2) continue;
        g.moveTo(line[0].x, line[0].y);
        for (let i = 1; i < line.length; i++) g.lineTo(line[i].x, line[i].y);
      }
      g.stroke({ width: (id === 'rama' ? 3.2 : 2.4) * px, color, alpha: 0.8, cap: 'round', join: 'round' });
    }
  }
}
