import { BlurFilter, Container, Text, type TextStyleOptions } from 'pixi.js';
import { lonLatToPixel } from '../hex.ts';
import type { GeoLabel, RiverData } from './mapData.ts';

interface Item { obj: Container; min: number; max: number; opacity: number }

const SERIF = 'Georgia, "Times New Roman", serif';

const STYLES: Record<GeoLabel['kind'] | 'river' | 'epic', TextStyleOptions> = {
  range:  { fontFamily: SERIF, fontSize: 15, fontWeight: 'bold', letterSpacing: 5, fill: 0xf7efdc, stroke: { color: 0x3b2a17, width: 3.5 } },
  region: { fontFamily: SERIF, fontSize: 15, fontStyle: 'italic', letterSpacing: 2, fill: 0xfff4dc, stroke: { color: 0x3b2a17, width: 3 } },
  sea:    { fontFamily: SERIF, fontSize: 18, fontStyle: 'italic', letterSpacing: 7, fill: 0xa9cdea },
  strait: { fontFamily: SERIF, fontSize: 12, fontStyle: 'italic', letterSpacing: 2, fill: 0xcde3f5 },
  river:  { fontFamily: SERIF, fontSize: 11, fontStyle: 'italic', fill: 0xd7ecff, stroke: { color: 0x163f63, width: 3 } },
  epic:   { fontFamily: SERIF, fontSize: 11, fontStyle: 'italic', fill: 0xffd98a, stroke: { color: 0x3b2a17, width: 3 } },
};

/**
 * World-space labels that keep a constant on-screen size and fade in/out by zoom band.
 * Call update(zoom) every frame; it only does work when the zoom changes.
 */
export class LabelLayer extends Container {
  private items: Item[] = [];
  private lastZoom = -1;

  add(obj: Container, min = 0, max = Infinity, opacity = 1): void {
    this.items.push({ obj, min, max, opacity });
    this.addChild(obj);
    this.lastZoom = -1;
  }

  update(zoom: number): void {
    if (zoom === this.lastZoom) return;
    this.lastZoom = zoom;
    for (const { obj, min, max, opacity } of this.items) {
      const a = fade(zoom, min, max) * opacity;
      obj.visible = a > 0.01;
      if (!obj.visible) continue;
      obj.alpha = a;
      obj.scale.set(1 / zoom);
    }
  }
}

export function addGeoLabels(layer: LabelLayer, labels: GeoLabel[]): void {
  for (const l of labels) {
    const c = new Container();
    c.position.copyFrom(lonLatToPixel(l.lon, l.lat));
    c.rotation = (l.angle * Math.PI) / 180;
    const text = l.kind === 'range' || l.kind === 'sea' ? l.text.toUpperCase() : l.text;
    const main = makeText(text, STYLES[l.kind]);
    c.addChild(main);
    if (l.epic && l.epic !== l.text) {
      const epic = makeText(l.epic, STYLES.epic);
      epic.y = main.height / 2 + 6;
      c.addChild(epic);
    }
    if (l.soft) c.filters = [new BlurFilter({ strength: 0.5, quality: 2 })];
    layer.add(c, l.zoom[0], l.zoom[1], l.soft ? 0.7 : 1);
  }
}

/** One label per river, placed along its longest line and rotated to follow it. */
export function addRiverLabels(layer: LabelLayer, rivers: RiverData[]): void {
  for (const r of rivers) {
    const pts = longestLine(r.lines).map(([lon, lat]) => lonLatToPixel(lon, lat));
    if (pts.length < 2) continue;
    const { x, y, angle } = pointAlong(pts, 0.45);
    const c = makeText(r.name, STYLES.river);
    c.position.set(x, y);
    // keep text upright
    c.rotation = angle > Math.PI / 2 ? angle - Math.PI : angle < -Math.PI / 2 ? angle + Math.PI : angle;
    const min = r.rank <= 5 ? 0.2 : r.rank <= 7 ? 0.6 : 1.1;
    layer.add(c, min);
  }
}

function makeText(text: string, style: TextStyleOptions): Text {
  const t = new Text({ text, style, resolution: 2 });
  t.anchor.set(0.5);
  return t;
}

/** 1 inside [min, max], ramping over the 25% beyond each edge. */
function fade(z: number, min: number, max: number): number {
  const up = min <= 0 ? 1 : clamp01((z - min) / (min * 0.25));
  const down = max === Infinity ? 1 : clamp01((max - z) / (max * 0.25));
  return Math.min(up, down);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function longestLine(lines: number[][]): [number, number][] {
  let best: [number, number][] = [], bestLen = -1;
  for (const flat of lines) {
    const pts: [number, number][] = [];
    let len = 0;
    for (let i = 0; i < flat.length; i += 2) {
      pts.push([flat[i], flat[i + 1]]);
      if (i) len += Math.hypot(flat[i] - flat[i - 2], flat[i + 1] - flat[i - 1]);
    }
    if (len > bestLen) { best = pts; bestLen = len; }
  }
  return best;
}

/** Point and direction at fraction f of a polyline's length. Angle is averaged over nearby points for stability. */
function pointAlong(pts: { x: number; y: number }[], f: number): { x: number; y: number; angle: number } {
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    seg.push(d);
    total += d;
  }
  let target = total * f, i = 0;
  while (i < seg.length - 1 && target > seg[i]) target -= seg[i++];
  const a = pts[i], b = pts[i + 1], u = seg[i] > 0 ? target / seg[i] : 0;
  const lo = pts[Math.max(0, i - 2)], hi = pts[Math.min(pts.length - 1, i + 3)];
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, angle: Math.atan2(hi.y - lo.y, hi.x - lo.x) };
}
