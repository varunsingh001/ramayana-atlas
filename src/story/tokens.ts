import { Container, Graphics, Rectangle, Sprite, Text, type Texture } from 'pixi.js';
import type { Point } from '../hex.ts';
import type { Character } from './content.ts';
import { FONT } from '../fonts.ts';
import { txChar } from '../i18n/i18n.ts';
import { drawDoll } from './dolls.ts';

interface View {
  id: string;
  alpha: number;
  c: Container;
  tag: Text;
  carry: Graphics;
  base: Point;  // world position
  slot: Point;  // screen-pixel offset (keeps a party side by side at any zoom)
  lift: number; // >1 while airborne (leaps, flights)
}

/** A travelled path; airborne journeys (flight, leap) are drawn dashed. */
export interface Trail { pts: Point[]; dashed: boolean }

const FIGURE_SCALE = 1.5;    // local figure units → screen px
const SPRITE_LOCAL_H = 46;   // sprite figures are 46 local units tall (≈69 px on screen); vector dolls ≈34
const SPRITE_SRC_H = 220;    // tallest sprite height in the PNGs (tools/cut_sprites.py TARGET_H), one shared scale
const FEET_Y = 14;           // local y of the feet for both sprites and dolls
const SLOT_GAP = 2;          // screen px between figures standing together
const SLOT_LIFT = -34;       // figures stand just above the location pin

/** Screen-pixel slot offsets for figures of the given screen widths standing side by side at one place. */
export function slotOffsets(widths: number[]): Point[] {
  const total = widths.reduce((s, w) => s + w, 0) + SLOT_GAP * Math.max(0, widths.length - 1);
  let x = -total / 2;
  return widths.map(w => {
    const centre = x + w / 2;
    x += w + SLOT_GAP;
    return { x: centre, y: SLOT_LIFT };
  });
}

/**
 * Character tokens, their travel trails, and built structures (the Setu). World-space layer;
 * tokens and line widths keep a constant on-screen size. Call update(zoom) every frame.
 */
export class TokenLayer extends Container {
  /** Called when a character figure is tapped. */
  onTap?: (id: string) => void;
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

  private sprites: Map<string, Texture>;
  private focus: string | null = null;
  private vimana: { c: Container; sprite: Sprite; shadow: Graphics; pos: Point; dir: Point; lift: number; alpha: number } | null = null;
  private vimanaActive = false;

  constructor(chars: Map<string, Character>, sprites: Map<string, Texture> = new Map()) {
    super();
    this.sortableChildren = true; // the followed figure (zIndex 1) draws over the others
    this.trailG.zIndex = -1;     // trails always under the figures
    this.chars = chars;
    this.sprites = sprites;
    this.addChild(this.trailG);
  }

  /** On-screen width (px) of a character's figure, for laying out a party side by side. */
  widthOf(id: string): number {
    const tex = this.sprites.get(id);
    return tex ? tex.width * (SPRITE_LOCAL_H / SPRITE_SRC_H) * FIGURE_SCALE : 32;
  }

  private view(id: string): View {
    let v = this.views.get(id);
    if (!v) {
      const ch = this.chars.get(id)!;
      const color = parseInt((ch.color ?? '#888888').slice(1), 16);
      const c = new Container();
      // carried item: a small mountain with herbs (Sanjeevani), held up above the head
      const carry = new Graphics()
        .poly([5, -18, 14, -38, 23, -18]).fill(0x6f6450).stroke({ width: 1.2, color: 0xffffff, alpha: 0.9 })
        .poly([11, -31, 14, -38, 17, -31]).fill(0xf4f7f9)
        .circle(10, -21, 2).fill(0x5fd35f).circle(17, -22, 2).fill(0x5fd35f).circle(14, -25, 1.6).fill(0x9cff7a);
      carry.visible = false;

      // the figure: an illustrated sprite if we have one, else the vector doll
      const tex = this.sprites.get(id);
      let figure: Container, top: number, halfW: number;
      if (tex) {
        figure = new Container();
        const disc = new Graphics()
          .ellipse(0, FEET_Y, 11, 3.2).fill({ color: 0x000000, alpha: 0.35 })
          .ellipse(0, FEET_Y - 0.5, 9.5, 2.6).fill(color).stroke({ width: 1, color: 0xffffff, alpha: 0.9 });
        const s = new Sprite(tex);
        s.anchor.set(0.5, 1);
        s.scale.set(SPRITE_LOCAL_H / SPRITE_SRC_H);
        s.y = FEET_Y + 1;
        figure.addChild(disc, s);
        top = FEET_Y - SPRITE_LOCAL_H;
        halfW = Math.max(11, s.width / 2);
        carry.position.set(-14, -8); // raise the carried mountain above the taller sprite head
      } else {
        figure = drawDoll(id, color);
        top = -20;
        halfW = 11;
      }

      // name tag, shown on hover
      const name = txChar(ch).name;
      const tag = new Text({
        text: name, resolution: 3,
        style: { fill: 0xffffff, fontSize: 8, fontWeight: '600', fontFamily: FONT, padding: 4, stroke: { color: 0x14100a, width: 2.2, alpha: 0.85, join: 'round' } },
      });
      tag.anchor.set(0.5, 0);
      tag.position.set(0, FEET_Y + 3);
      tag.visible = false;
      c.addChild(figure, carry, tag);
      c.label = name;
      c.eventMode = 'static';
      c.cursor = 'help';
      c.hitArea = new Rectangle(-halfW, top, halfW * 2, FEET_Y + 2 - top);
      c.on('pointerover', () => { tag.visible = true; figure.scale.set(1.12); });
      c.on('pointerout', () => { tag.visible = false; figure.scale.set(1); });
      c.on('pointertap', () => this.onTap?.(id));
      v = { id, alpha: 1, c, tag, carry, base: { x: 0, y: 0 }, slot: { x: 0, y: 0 }, lift: 1 };
      this.views.set(id, v);
      this.addChild(c);
    }
    return v;
  }

  refreshLang(): void {
    for (const [id, v] of this.views) {
      const name = txChar(this.chars.get(id)!).name;
      v.tag.text = name;
      v.c.label = name;
    }
  }

  /** Show a token at a world position with a screen slot offset. lift > 1 draws it larger (airborne). */
  pose(id: string, base: Point, slot: Point, alpha = 1, lift = 1): void {
    const v = this.view(id);
    v.base = base;
    v.slot = slot;
    v.lift = lift;
    v.alpha = alpha;
    v.c.visible = alpha > 0;
    this.place(v);
  }

  /** Highlight one character's figure and trails (others dimmed); null shows everyone equally. */
  setFocus(id: string | null): void {
    if (id === this.focus) return;
    this.focus = id;
    for (const v of this.views.values()) this.place(v);
    this.trailsDirty = true;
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

  /** Show or hide the Pushpaka Vimana in flight at `pos`, facing `dir`, scaled by `lift`. */
  setPushpaka(pos: Point | null, dir: Point = { x: 1, y: 0 }, lift = 1, alpha = 1): void {
    if (!pos || alpha <= 0 || !this.sprites.has('pushpaka')) {
      this.vimanaActive = false;
      if (this.vimana) this.vimana.c.visible = false;
      return;
    }
    if (!this.vimana) {
      const tex = this.sprites.get('pushpaka')!;
      const c = new Container();
      c.zIndex = -0.2;
      c.eventMode = 'none';
      const shadow = new Graphics().ellipse(0, 0, 26, 8).fill({ color: 0x08131f, alpha: 0.32 });
      const sprite = new Sprite(tex);
      sprite.anchor.set(0.5, 0.72);
      c.addChild(shadow, sprite);
      this.addChild(c);
      this.vimana = { c, sprite, shadow, pos, dir, lift, alpha };
    }
    this.vimanaActive = true;
    this.vimana.pos = pos;
    this.vimana.dir = dir;
    this.vimana.lift = lift;
    this.vimana.alpha = alpha;
    this.vimana.c.visible = true;
    this.placePushpaka();
  }

  update(zoom: number): void {
    if (zoom !== this.zoom) {
      this.zoom = zoom;
      for (const v of this.views.values()) this.place(v);
      if (this.vimanaActive) this.placePushpaka();
    }
    if (this.trailsDirty || Math.abs(zoom / (this.trailZoom || zoom) - 1) > 0.05) this.drawTrails();
  }

  private placePushpaka(): void {
    const v = this.vimana;
    if (!v || !this.vimanaActive) return;
    const z = this.zoom;
    const baseScale = (80 / v.sprite.texture.width) * FIGURE_SCALE;
    const s = (baseScale * v.lift) / z;
    const face = v.dir.x < 0 ? -1 : 1;
    const slope = Math.atan2(v.dir.y, Math.abs(v.dir.x) || 1);
    const tilt = Math.max(-0.22, Math.min(0.22, slope * 0.35)) * face;
    v.c.alpha = v.alpha;
    v.c.position.set(v.pos.x, v.pos.y);
    v.sprite.scale.set(face * s, s);
    v.sprite.rotation = tilt;
    v.sprite.y = -((v.lift - 1) * 44) / z;
    v.shadow.scale.set((v.lift * 0.9) / z);
    v.shadow.y = 10 / z;
    v.shadow.alpha = Math.max(0.25, 1 - (v.lift - 1) * 0.45);
  }

  private place(v: View): void {
    const z = this.zoom;
    const focused = this.focus === v.id;
    v.c.alpha = v.alpha * (this.focus && !focused ? 0.3 : 1);
    v.c.zIndex = focused ? 1 : 0;
    v.c.scale.set((v.lift * FIGURE_SCALE * (focused ? 1.15 : 1)) / z);
    v.c.position.set(v.base.x + v.slot.x / z, v.base.y + (v.slot.y - (v.lift - 1) * 40) / z);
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

    // journeys in progress glow: soft golden light under the line, like a lamp carried along the road
    const live = [...this.live.values()].filter(l => l.pts.length > 1);
    if (live.length) {
      for (const l of live) polyline(g, l.pts);
      g.stroke({ width: 18 * px, color: 0xffb347, alpha: 0.12, cap: 'round', join: 'round' });
      for (const l of live) polyline(g, l.pts);
      g.stroke({ width: 9 * px, color: 0xffc96b, alpha: 0.28, cap: 'round', join: 'round' });
      for (const l of live) polyline(g, l.pts);
      g.stroke({ width: 4 * px, color: 0xfff1c4, alpha: 0.55, cap: 'round', join: 'round' });
    }

    // draw the focused character (else Rama) last so that journey sits on top
    const top = this.focus ?? 'rama';
    const ids = [...new Set([...this.trails.keys(), ...this.live.keys()])].sort((a, b) => (a === top ? 1 : b === top ? -1 : 0));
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
      const w = this.focus ? (id === this.focus ? 4.4 : 1.6) : id === 'rama' ? 3.2 : 2.4;
      const a = this.focus ? (id === this.focus ? 1 : 0.15) : 0.8;
      g.stroke({ width: w * px, color, alpha: a, cap: 'round', join: 'round' });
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
