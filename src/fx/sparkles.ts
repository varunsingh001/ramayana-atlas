// Twinkling star particles for magical moments. World-space layer; particle size and drift are in
// screen pixels so the effect looks the same at any zoom. Disabled under prefers-reduced-motion.

import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Point } from '../hex.ts';
import { reducedMotion } from '../anim.ts';

const POOL = 180;
const COLORS = [0xfff4c2, 0xffd166, 0xffffff, 0xffe8a3, 0xc9f0ff];

interface P { g: Graphics; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; spin: number }

export class Sparkles extends Container {
  private free: Graphics[] = [];
  private live: P[] = [];
  private aura: Point[] = [];
  private auraAcc = 0;
  private zoom = 1;

  constructor() {
    super();
    this.eventMode = 'none';
    const contexts = COLORS.map(c => new GraphicsContext()
      .circle(0, 0, 5).fill({ color: c, alpha: 0.28 })     // soft glow
      .star(0, 0, 4, 7, 1.8).fill(c)
      .circle(0, 0, 1.6).fill(0xffffff));
    for (let i = 0; i < POOL; i++) {
      const g = new Graphics(contexts[i % contexts.length]);
      g.visible = false;
      this.free.push(g);
      this.addChild(g);
    }
  }

  /** Keep a gentle continuous sparkle around these world points (null/[] to stop). */
  setAura(points: Point[] | null): void {
    this.aura = reducedMotion ? [] : points ?? [];
  }

  /** Burst of n sparkles around a world point (spread in screen px). */
  burst(p: Point, n = 1, spread = 16): void {
    if (reducedMotion) return;
    for (let i = 0; i < n; i++) {
      const g = this.free.pop();
      if (!g) return;
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
      g.visible = true;
      this.live.push({
        g, x: p.x, y: p.y,
        vx: Math.cos(a) * r, vy: Math.sin(a) * r - 6, // stored as screen-px offsets that grow over life
        age: 0, life: 800 + Math.random() * 800, size: 0.7 + Math.random() * 0.8, spin: (Math.random() - 0.5) * 4,
      });
    }
  }

  update(dtMs: number, zoom: number): void {
    this.zoom = zoom;
    // aura: ~10 sparkles per second per point
    if (this.aura.length) {
      this.auraAcc += dtMs;
      while (this.auraAcc > 100) {
        this.auraAcc -= 100;
        for (const p of this.aura) this.burst(p, 1, 26);
      }
    }
    const z = this.zoom;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i];
      s.age += dtMs;
      const t = s.age / s.life;
      if (t >= 1) {
        s.g.visible = false;
        this.free.push(s.g);
        this.live.splice(i, 1);
        continue;
      }
      const drift = 0.35 + t;                          // move outward and upward as it ages
      s.g.position.set(s.x + (s.vx * drift) / z, s.y + (s.vy * drift - 10 * t) / z);
      const twinkle = Math.sin(t * Math.PI);           // fade in and out
      s.g.scale.set((s.size * (0.6 + twinkle * 0.6)) / z);
      s.g.alpha = twinkle;
      s.g.rotation += (s.spin * dtMs) / 1000;
    }
  }
}
