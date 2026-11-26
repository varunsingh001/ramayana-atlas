// Diwali: clay lamps (diyas) lit one by one around a place, flickering. World-space layer; each lamp
// keeps a constant on-screen size. Under prefers-reduced-motion all lamps are lit at once, steady.

import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Point } from '../hex.ts';
import { reducedMotion } from '../anim.ts';

const COUNT = 90;
const RADIUS = 70;        // world px (~70 km) around the place
const LIGHT_MS = 2600;    // time to light all lamps

interface Lamp { c: Container; flame: Graphics; glow: Graphics; dx: number; dy: number; phase: number; at: number }

const CTX = {
  glow: new GraphicsContext().circle(0, -3, 9).fill({ color: 0xffb347, alpha: 0.28 }).circle(0, -3, 5).fill({ color: 0xffd27a, alpha: 0.35 }),
  bowl: new GraphicsContext().ellipse(0, 1, 5, 2.4).fill(0x8a3f1c).ellipse(0, 0, 4.2, 1.2).fill(0xc0662f),
  flame: new GraphicsContext().moveTo(0, -8).bezierCurveTo(3, -4, 2.4, 0, 0, 0).bezierCurveTo(-2.4, 0, -3, -4, 0, -8).fill(0xffc23a)
    .moveTo(0, -5.5).bezierCurveTo(1.4, -3.4, 1.1, -1, 0, -1).bezierCurveTo(-1.1, -1, -1.4, -3.4, 0, -5.5).fill(0xfff4c2),
};

export class Diyas extends Container {
  private lamps: Lamp[] = [];
  private centre: Point | null = null;
  private start = 0; // performance.now() when lighting began (wall clock: robust to slow frames)
  private t = 0;

  constructor() {
    super();
    this.eventMode = 'none';
    // deterministic scatter: a sunflower spiral, so lamps fill the disc evenly
    for (let i = 0; i < COUNT; i++) {
      const r = RADIUS * Math.sqrt((i + 0.5) / COUNT), a = i * 2.39996;
      const c = new Container();
      const glow = new Graphics(CTX.glow), flame = new Graphics(CTX.flame);
      c.addChild(glow, new Graphics(CTX.bowl), flame);
      c.visible = false;
      this.addChild(c);
      this.lamps.push({ c, flame, glow, dx: r * Math.cos(a), dy: r * Math.sin(a) * 0.8, phase: i * 1.7, at: (r / RADIUS) * LIGHT_MS * (0.8 + 0.4 * ((i * 37) % 10) / 10) });
    }
    this.visible = false;
  }

  /** Light the lamps around a world point (null puts them out). Re-lighting the same point is a no-op. */
  setAt(p: Point | null): void {
    if (p && this.centre && p.x === this.centre.x && p.y === this.centre.y) return;
    this.centre = p;
    this.visible = !!p;
    this.start = performance.now() - (reducedMotion ? LIGHT_MS * 2 : 0); // lighting spreads outward from the centre
  }

  update(_dtMs: number, zoom: number): void {
    if (!this.centre) return;
    this.t = performance.now() - this.start;
    const s = 1 / zoom;
    for (const l of this.lamps) {
      const lit = this.t >= l.at;
      l.c.visible = lit;
      if (!lit) continue;
      l.c.position.set(this.centre.x + l.dx, this.centre.y + l.dy);
      const grow = Math.min(1, (this.t - l.at) / 300); // each flame catches over 0.3 s
      l.c.scale.set(s * 1.3 * (0.75 + 0.25 * grow));
      if (!reducedMotion) {
        const f = Math.sin(this.t / 90 + l.phase) * 0.5 + Math.sin(this.t / 37 + l.phase * 2) * 0.5;
        l.flame.scale.set(1 + f * 0.08, (1 + f * 0.16) * grow);
        l.glow.alpha = 0.75 + f * 0.25;
      }
    }
  }
}
