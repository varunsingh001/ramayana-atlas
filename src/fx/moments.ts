// Event atmosphere: a warm light pool under the current place, arrival ripples, a glowing head on
// every journey in progress (shedding embers), and a themed effect per event (battle, fire, petals,
// divine light, sorrow, fireworks). Two world-space layers: `under` sits below the figures (light,
// ripples, beams), `over` above them (particles). Sizes and drift are in screen px, so the effect
// looks the same at any zoom. Under prefers-reduced-motion only the steady light pool and beam remain.

import { Container, Sprite, Texture } from 'pixi.js';
import type { Point } from '../hex.ts';
import { reducedMotion } from '../anim.ts';

export type FxTheme = 'battle' | 'fire' | 'petals' | 'divine' | 'sorrow' | 'fireworks';

const TEX = 64; // glow texture size (px)

/** Pixel textures painted once on a canvas (soft glow, ring, petal, beam). */
function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  return Texture.from(c);
}

let tex: { glow: Texture; ring: Texture; petal: Texture; beam: Texture; dusk: Texture } | null = null;
function textures() {
  tex ??= {
    // inverse spotlight: nearly clear at the centre, solid towards the edge (tinted per theme)
    dusk: canvasTexture(256, 256, g => {
      const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      r.addColorStop(0, 'rgba(255,255,255,0.4)');
      r.addColorStop(0.04, 'rgba(255,255,255,0.45)');
      r.addColorStop(0.17, 'rgba(255,255,255,1)');
      r.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    }),
    glow: canvasTexture(TEX, TEX, g => {
      const r = g.createRadialGradient(TEX / 2, TEX / 2, 0, TEX / 2, TEX / 2, TEX / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      r.addColorStop(0.6, 'rgba(255,255,255,0.14)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, TEX, TEX);
    }),
    ring: canvasTexture(128, 128, g => {
      const r = g.createRadialGradient(64, 64, 40, 64, 64, 63);
      r.addColorStop(0, 'rgba(255,255,255,0)');
      r.addColorStop(0.7, 'rgba(255,255,255,0.9)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    }),
    petal: canvasTexture(16, 24, g => {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(8, 1); g.bezierCurveTo(16, 8, 14, 20, 8, 23); g.bezierCurveTo(2, 20, 0, 8, 8, 1);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(7.4, 5, 1.2, 15);
    }),
    beam: canvasTexture(48, 256, g => {
      const h = g.createLinearGradient(0, 0, 48, 0);
      h.addColorStop(0, 'rgba(255,255,255,0)');
      h.addColorStop(0.5, 'rgba(255,255,255,1)');
      h.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = h; g.fillRect(0, 0, 48, 256);
      g.globalCompositeOperation = 'destination-in';
      const v = g.createLinearGradient(0, 0, 0, 256);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(0.75, 'rgba(0,0,0,0.85)');
      v.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = v; g.fillRect(0, 0, 48, 256);
    }),
  };
  return tex;
}

/** Tint of the light pool per theme; default is warm lamplight. */
const LIGHT: Record<FxTheme | 'none', number> = {
  none: 0xffb84d, battle: 0xff5a2a, fire: 0xff6a1a, petals: 0xffc46b, divine: 0xfff0c0, sorrow: 0x7fa6d9, fireworks: 0xffb347,
};

/** Dusk around the place: [tint, strength]. Dims the map so the light reads as glowing. */
const DUSK: Record<FxTheme | 'none' | 'celebrate', [number, number]> = {
  none: [0x0b1426, 0], battle: [0x2a0906, 0.62], fire: [0x2a0c04, 0.62], petals: [0x1c1018, 0.3], divine: [0x14100a, 0.55],
  sorrow: [0x0c1628, 0.6], fireworks: [0x070c1c, 0.78], celebrate: [0x070c1c, 0.78],
};
const DUSK_D = 4200; // screen px across: covers any viewport around the place

const EMBER =[0xffd27a, 0xffb347, 0xfff4c2, 0xffe08a];
const FLAME = [0xff4d1a, 0xff7a1a, 0xffb02e, 0xffd45c];
const PETAL = [0xffa41b, 0xffc93c, 0xff5d7a, 0xff8fa3, 0xfff3e0, 0xe8402e];
const FIREWORK = [0xffd166, 0xff6b6b, 0x7bdff2, 0xb388ff, 0x8affc1, 0xffffff, 0xff9f43];

interface Particle {
  s: Sprite;
  ax: number; ay: number;   // world anchor
  x: number; y: number;     // screen-px offset from the anchor
  vx: number; vy: number;   // px/s
  grav: number; drag: number;
  age: number; life: number;
  size: number;             // screen px (diameter / petal length)
  spin: number; sway: number; phase: number;
  streak: boolean;          // stretched along the velocity (sparks)
  flat: boolean;            // petals: a sprite drawn at its texture's aspect, normal blend
}

interface Spawn {
  tex?: Texture; tint: number; x: number; y: number; vx?: number; vy?: number; grav?: number; drag?: number;
  life: number; size: number; spin?: number; sway?: number; streak?: boolean;
}

/** Pooled sprite particles living in one container. */
class Particles {
  private free: Sprite[] = [];
  private live: Particle[] = [];
  private layer: Container;
  private cap: number;
  constructor(layer: Container, cap: number) { this.layer = layer; this.cap = cap; }

  get count(): number { return this.live.length; }

  spawn(at: Point, o: Spawn): void {
    if (reducedMotion || this.live.length >= this.cap) return;
    const t = o.tex ?? textures().glow;
    let s = this.free.pop();
    if (!s) { s = new Sprite(t); s.anchor.set(0.5); this.layer.addChild(s); }
    s.texture = t;
    const flat = t === textures().petal;
    s.blendMode = flat ? 'normal' : 'add';
    s.tint = o.tint;
    s.visible = true;
    s.rotation = Math.random() * Math.PI * 2;
    this.live.push({
      s, ax: at.x, ay: at.y, x: o.x, y: o.y, vx: o.vx ?? 0, vy: o.vy ?? 0, grav: o.grav ?? 0, drag: o.drag ?? 0,
      age: 0, life: o.life, size: o.size, spin: o.spin ?? 0, sway: o.sway ?? 0, phase: Math.random() * 6.28,
      streak: !!o.streak, flat,
    });
  }

  update(dtMs: number, z: number): void {
    const dt = dtMs / 1000;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.age += dtMs;
      const t = p.age / p.life;
      if (t >= 1) { p.s.visible = false; this.free.push(p.s); this.live.splice(i, 1); continue; }
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const sway = p.sway ? Math.sin(p.age / 380 + p.phase) * p.sway : 0;
      p.s.position.set(p.ax + (p.x + sway) / z, p.ay + p.y / z);
      // fade in fast, hold, fade out
      p.s.alpha = Math.min(1, t * 8) * (t > 0.6 ? (1 - t) / 0.4 : 1);
      const w = p.s.texture.width;
      if (p.streak) {
        const v = Math.hypot(p.vx, p.vy);
        p.s.rotation = Math.atan2(p.vy, p.vx);
        p.s.scale.set((p.size + v * 0.06) / w / z, (p.size * 0.35) / w / z);
      } else if (p.flat) {
        p.s.rotation += p.spin * dt;
        p.s.scale.set((p.size * (0.55 + 0.45 * Math.abs(Math.cos(p.age / 300 + p.phase)))) / p.s.texture.height / z, p.size / p.s.texture.height / z);
      } else {
        p.s.scale.set((p.size * (1 - 0.4 * t)) / w / z);
      }
    }
  }

  clear(): void {
    for (const p of this.live) { p.s.visible = false; this.free.push(p.s); }
    this.live.length = 0;
  }
}

interface Ripple { s: Sprite; p: Point; age: number; delay: number; size: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

export class EventFx {
  readonly under = new Container();
  readonly over = new Container();
  private low: Particles;
  private high: Particles;
  private light: Sprite;
  private beam: Sprite;
  private dusk: Sprite;
  private duskAlpha = 0;
  private duskTarget = 0;
  private heads: Sprite[] = [];
  private headPts: Point[] = [];
  private ripples: Ripple[] = [];
  private scene: { p: Point; theme: FxTheme | null; big: boolean } | null = null;
  private clock = 0;                                   // ms since the scene started
  private acc = 0;                                     // spawn accumulator (continuous emitters)
  private nextBurst = 0;                               // ms until the next battle clash / firework
  private zoom = 1;

  constructor() {
    this.under.eventMode = 'none';
    this.over.eventMode = 'none';
    const t = textures();
    this.light = new Sprite(t.glow);
    this.light.anchor.set(0.5);
    this.light.blendMode = 'add';
    this.light.visible = false;
    this.beam = new Sprite(t.beam);
    this.beam.anchor.set(0.5, 1);
    this.beam.blendMode = 'add';
    this.beam.visible = false;
    this.dusk = new Sprite(t.dusk);
    this.dusk.anchor.set(0.5);
    this.dusk.visible = false;
    this.under.addChild(this.dusk, this.light, this.beam);
    this.low = new Particles(this.under, 300);
    this.high = new Particles(this.over, 500);
  }

  /** Atmosphere for the current event at world point p (null clears it). Same scene again is a no-op. */
  setScene(p: Point | null, theme: FxTheme | null = null, big = false): void {
    const s = this.scene;
    if (p && s && s.p.x === p.x && s.p.y === p.y && s.theme === theme && s.big === big) return;
    this.scene = p ? { p, theme, big } : null;
    this.clock = 0;
    this.acc = 0;
    this.nextBurst = 0;
    this.light.visible = !!p;
    this.beam.visible = !!p && theme === 'divine';
    const [duskTint, duskStrength] = DUSK[big ? 'celebrate' : theme ?? 'none'];
    this.duskTarget = p ? duskStrength : 0;
    if (p && duskStrength) {
      // a new place while still dim: move the dusk with it (it is centred on the place)
      this.dusk.position.set(p.x, p.y);
      this.dusk.tint = duskTint;
    }
    if (p) {
      this.light.position.set(p.x, p.y);
      this.light.tint = LIGHT[theme ?? 'none'];
      this.beam.position.set(p.x, p.y);
      this.beam.tint = 0xfff2cf;
    } else {
      this.high.clear();
    }
  }

  /** An expanding ring of light at p (arrivals, new events). */
  ripple(p: Point, tint = 0xffd27a, size = 150): void {
    if (reducedMotion) return;
    for (let k = 0; k < 2; k++) {
      const s = new Sprite(textures().ring);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = tint;
      s.visible = false;
      this.under.addChild(s);
      this.ripples.push({ s, p, age: 0, delay: k * 260, size: size * (1 - k * 0.25) });
    }
  }

  /** Glowing heads of journeys in progress (null/[] when none). They shed embers as they move. */
  setHeads(pts: Point[] | null): void {
    this.headPts = pts ?? [];
    const t = textures();
    while (this.heads.length < this.headPts.length) {
      const s = new Sprite(t.glow);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = 0xffc65a;
      this.under.addChild(s);
      this.heads.push(s);
    }
    this.heads.forEach((s, i) => {
      const p = this.headPts[i];
      s.visible = !!p;
      if (p) s.position.set(p.x, p.y);
    });
  }

  update(dtMs: number, zoom: number): void {
    const z = (this.zoom = zoom);
    dtMs = Math.min(dtMs, 100); // a backgrounded tab must not dump seconds of particles at once

    // dusk eases towards its target (~0.8 s), so scenes darken and brighten gently
    const step = reducedMotion ? 1 : dtMs / 800;
    this.duskAlpha += Math.max(-step, Math.min(step, this.duskTarget - this.duskAlpha));
    this.dusk.visible = this.duskAlpha > 0.005;
    if (this.dusk.visible) {
      this.dusk.alpha = this.duskAlpha;
      this.dusk.scale.set(DUSK_D / 256 / z);
    }

    // journey heads: a pulsing orb, embers left behind
    const pulse = 1 + 0.12 * Math.sin(performance.now() / 140);
    for (let i = 0; i < this.headPts.length; i++) {
      this.heads[i].scale.set((150 * pulse) / TEX / z);
      this.heads[i].alpha = 1;
      const n = Math.random() < dtMs / 12 ? 1 : 0;
      for (let k = 0; k < n + (Math.random() < 0.3 ? 1 : 0); k++) {
        this.high.spawn(this.headPts[i], {
          tint: pick(EMBER), x: rnd(-6, 6), y: rnd(-6, 6), vx: rnd(-14, 14), vy: rnd(-4, 18), drag: 1.2,
          life: rnd(800, 1700), size: rnd(6, 12),
        });
      }
    }

    // ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dtMs;
      const t = (r.age - r.delay) / 1300;
      if (t < 0) continue;
      if (t >= 1) { r.s.destroy(); this.ripples.splice(i, 1); continue; }
      const e = 1 - (1 - t) ** 3;
      r.s.visible = true;
      r.s.position.set(r.p.x, r.p.y);
      r.s.scale.set((r.size * (0.15 + 0.85 * e)) / 128 / z, (r.size * 0.8 * (0.15 + 0.85 * e)) / 128 / z);
      r.s.alpha = (1 - t) * 0.9;
    }

    this.updateScene(dtMs, z);
    this.low.update(dtMs, z);
    this.high.update(dtMs, z);
  }

  private updateScene(dtMs: number, z: number): void {
    const sc = this.scene;
    if (!sc) return;
    this.clock += dtMs;
    const now = this.clock;
    const intro = Math.min(1, now / 900); // light swells in

    // the light pool
    let size = sc.big ? 420 : sc.theme ? 260 : 200;
    let alpha = sc.theme === 'sorrow' ? 0.4 : sc.theme ? 0.55 : 0.4;
    if (!reducedMotion) {
      const breathe = Math.sin(now / 900);
      size *= 1 + 0.06 * breathe;
      alpha *= 0.85 + 0.15 * breathe;
      if (sc.theme === 'fire') alpha *= 0.8 + 0.35 * Math.random();
    }
    this.light.scale.set((size * intro) / TEX / z, (size * 0.8 * intro) / TEX / z);
    this.light.alpha = alpha * intro;

    if (sc.theme === 'divine') {
      const flick = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(now / 500);
      this.beam.scale.set((80 * (0.7 + 0.3 * flick)) / 48 / z, (320 * intro) / 256 / z);
      this.beam.alpha = 0.8 * flick * intro;
    }
    if (reducedMotion || !sc.theme) return;

    const p = sc.p, dt = dtMs;
    // continuous emitters: `rate` particles per second
    const emit = (rate: number, fn: () => void) => {
      this.acc += (rate * dt) / 1000;
      while (this.acc >= 1) { this.acc -= 1; fn(); }
    };
    switch (sc.theme) {
      case 'fire':
        emit(55, () => {
          if (Math.random() < 0.25) {
            // rising tongue of flame: a big soft glow
            this.low.spawn(p, { tint: pick(FLAME), x: rnd(-60, 60), y: rnd(-10, 20), vy: rnd(-70, -40), life: rnd(700, 1100), size: rnd(40, 75) });
          } else {
            this.high.spawn(p, { tint: pick(FLAME), x: rnd(-70, 70), y: rnd(-20, 20), vx: rnd(-10, 10), vy: rnd(-110, -50), drag: 0.4, sway: rnd(4, 12), life: rnd(1100, 2200), size: rnd(3, 8) });
          }
        });
        break;
      case 'petals':
        emit(16, () => this.high.spawn(p, {
          tex: textures().petal, tint: pick(PETAL), x: rnd(-180, 180), y: rnd(-200, -110), vx: rnd(-8, 8), vy: rnd(32, 55),
          sway: rnd(10, 24), spin: rnd(-2.5, 2.5), life: rnd(3600, 4800), size: rnd(8, 12),
        }));
        break;
      case 'divine':
        emit(14, () => this.high.spawn(p, { tint: pick([0xfff4c2, 0xffffff, 0xffe8a3]), x: rnd(-34, 34), y: rnd(-20, 10), vy: rnd(-55, -25), sway: rnd(3, 8), life: rnd(1800, 2800), size: rnd(3, 7) }));
        break;
      case 'sorrow':
        emit(9, () => this.high.spawn(p, { tint: pick([0xa9c4e8, 0xcfdcf0, 0x8fb0d8]), x: rnd(-140, 140), y: rnd(-150, -60), vy: rnd(14, 26), sway: rnd(4, 10), life: rnd(3000, 4200), size: rnd(3, 6) }));
        break;
      case 'battle':
        this.nextBurst -= dt;
        if (this.nextBurst <= 0) {
          this.nextBurst = rnd(320, 750);
          this.clash(p, rnd(-55, 55), rnd(-40, 25));
        }
        emit(10, () => this.high.spawn(p, { tint: pick([0xff7a1a, 0xffb347, 0xff4d1a]), x: rnd(-80, 80), y: rnd(-20, 25), vy: rnd(-40, -15), sway: 6, life: rnd(900, 1600), size: rnd(3, 6) }));
        break;
      case 'fireworks':
        this.nextBurst -= dt;
        if (this.nextBurst <= 0) {
          this.nextBurst = rnd(420, 950);
          this.firework(p, rnd(-170, 170), rnd(-190, -70));
        }
        break;
    }
  }

  /** A clash of arms: a white-hot flash and a spray of sparks. */
  private clash(p: Point, x: number, y: number): void {
    this.high.spawn(p, { tint: 0xfff0d0, x, y, life: 260, size: rnd(50, 80) });
    const n = 10 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(120, 280);
      this.high.spawn(p, { tint: pick([0xffd166, 0xff9f43, 0xff5a2a, 0xffffff]), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 160, drag: 3, life: rnd(320, 600), size: rnd(7, 12), streak: true });
    }
    if (Math.random() < 0.35) this.ripple({ x: p.x + x / this.zoom, y: p.y + y / this.zoom }, 0xff7a3a, 90);
  }

  /** A firework: a rising spark, then a ring of coloured stars with gravity. */
  private firework(p: Point, x: number, y: number): void {
    const rise = 550;
    this.high.spawn(p, { tint: 0xfff4c2, x: x * 0.85, y: 20, vx: (x * 0.15) / (rise / 1000), vy: (y - 20) / (rise / 1000), life: rise, size: 6, streak: true });
    const color = pick(FIREWORK), color2 = pick(FIREWORK);
    setTimeout(() => {
      if (!this.scene || this.scene.theme !== 'fireworks') return;
      this.high.spawn(p, { tint: color, x, y, life: 320, size: 70 });
      const n = 34;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05), v = rnd(90, 150);
        this.high.spawn(p, { tint: i % 3 ? color : color2, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 55, drag: 1.4, life: rnd(1200, 1800), size: rnd(5, 8) });
      }
    }, rise);
  }
}
