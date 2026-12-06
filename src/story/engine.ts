// Story state machine. State at event i is always derived by replaying events 0..i (cheap; paths are
// cached), so jumping/scrubbing can never leave stale state. Only single forward steps are animated.

import { lonLatToPixel, type Point } from '../hex.ts';
import { tween, wait, linear, reducedMotion } from '../anim.ts';
import type { Camera } from '../camera.ts';
import type { Fog } from '../map/fog.ts';
import type { PathFinder, Route } from '../path.ts';
import type { Content, StoryEvent } from './content.ts';
import { slotOffsets, type TokenLayer, type Trail } from './tokens.ts';
import type { Sparkles } from '../fx/sparkles.ts';
import type { EventFx } from '../fx/moments.ts';
import type { Narrator } from '../audio/narrator.ts';
import { haversineKm, polylineKm } from '../geo.ts';

const REVEAL_AT_LOCATION = 5; // hex radius uncovered around each event location
const REVEAL_ALONG_PATH = 3;  // hex radius uncovered along each journey
const SPEED = 0.28;           // world px per ms

type Move = NonNullable<StoryEvent['moves']>[number];

interface Snapshot {
  pos: Map<string, string>;          // token -> location id
  trails: Map<string, Trail[]>;
  bridges: Point[][];
}

export interface EngineDeps {
  content: Content;
  paths: PathFinder;
  tokens: TokenLayer;
  fog: Fog;
  camera: Camera;
  sparkles: Sparkles;
  fx: EventFx;
  narrator?: Narrator;
}

const airborne = (m: Move) => m.mode === 'flight' || m.mode === 'leap';

export class StoryEngine {
  index = -1;           // -1 = intro, before the first event
  playing = false;
  fogEnabled = true;
  private gen = 0;      // bumps on every navigation; stale async work checks it and bails
  private timer = 0;
  private listeners: (() => void)[] = [];
  private d: EngineDeps;

  constructor(deps: EngineDeps) {
    this.d = deps;
    deps.narrator?.onChange(() => {
      if (this.playing && this.timer && deps.narrator?.enabled) {
        clearTimeout(this.timer);
        this.timer = 0;
        void this.waitAndAdvance(this.gen, deps.narrator.currentGen);
      }
    });
  }

  get events(): StoryEvent[] { return this.d.content.events; }
  get current(): StoryEvent | null { return this.events[this.index] ?? null; }
  get isLast(): boolean { return this.index === this.events.length - 1; }

  onChange(fn: () => void): void { this.listeners.push(fn); }
  private emit(): void { for (const fn of this.listeners) fn(); }

  // ---------- navigation ----------
  next(): void { if (!this.isLast) void this.goTo(this.index + 1, true); else this.pause(); }
  prev(): void { this.pause(); void this.goTo(this.index - 1, false); }
  first(): void { this.pause(); void this.goTo(-1, false); }
  last(): void { this.pause(); void this.goTo(this.events.length - 1, false); }

  play(): void {
    this.playing = true;
    if (this.isLast) void this.goTo(-1, false);
    this.next();
  }

  pause(): void {
    this.playing = false;
    clearTimeout(this.timer);
    this.timer = 0;
    this.d.narrator?.stop();
    this.emit();
  }

  togglePlay(): void { if (this.playing) this.pause(); else this.play(); }

  /** Character whose journey is highlighted (null = everyone). */
  focus: string | null = null;

  /** Follow one character: highlight their trails and frame their whole journey so far. */
  follow(id: string | null): void {
    this.focus = id;
    this.d.tokens.setFocus(id);
    this.emit();
    if (!id) return;
    const s = this.snapshot(this.index);
    const pts = (s.trails.get(id) ?? []).flatMap(t => t.pts);
    const at = s.pos.get(id);
    if (at) pts.push(this.loc(at));
    if (!pts.length) return;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), pad = 80;
    void this.d.camera.flyToRect(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, 900, 0.12, 1.6);
  }

  /** True if the character has appeared on the map by the current event. */
  hasAppeared(id: string): boolean {
    for (let k = 0; k <= this.index; k++) {
      const e = this.events[k];
      if ((e.place ?? []).some(p => p.char === id) || (e.moves ?? []).some(m => m.char === id)) return true;
    }
    return false;
  }

  setFog(on: boolean): void {
    this.fogEnabled = on;
    this.d.fog.visible = on && this.index >= 0;
    this.emit();
  }

  /** Re-frame the current event (e.g. after a resize). */
  reframe(): void { this.frame(this.index, 300); }

  async goTo(i: number, animate: boolean): Promise<void> {
    i = Math.max(-1, Math.min(this.events.length - 1, i));
    const gen = ++this.gen;
    clearTimeout(this.timer);
    this.timer = 0;
    const stepping = animate && i === this.index + 1 && i >= 0;
    if (stepping) this.apply(this.snapshot(this.index)); // settle any half-finished animation first
    this.index = i;
    this.d.fog.visible = this.fogEnabled && i >= 0;
    this.d.narrator?.play(this.events[i]?.id ?? 'intro');
    const audioGen = this.d.narrator?.currentGen ?? 0;
    this.emit();

    if (stepping) {
      await this.animateStep(this.events[i], gen);
      if (gen !== this.gen) return;
      this.apply(this.snapshot(i));
      if (this.playing) {
        if (this.isLast) this.pause();
        else if (this.d.narrator?.enabled) await this.waitAndAdvance(gen, audioGen);
        else this.timer = window.setTimeout(() => this.next(), readingTime(this.events[i]));
      }
    } else {
      this.apply(this.snapshot(i));
      this.frame(i, 700);
    }
  }

  private async waitAndAdvance(gen: number, audioGen: number): Promise<void> {
    const minPause = wait(2500);
    await this.d.narrator?.whenEnded(audioGen);
    await wait(600);
    await minPause;
    if (gen === this.gen && this.playing && !this.isLast) this.next();
  }

  // ---------- state ----------
  private loc(id: string): Point {
    const l = this.d.content.locations.get(id)!;
    return lonLatToPixel(l.lon, l.lat);
  }

  private route(m: Move): Route {
    return this.d.paths.route(`${m.from}>${m.to}:${m.mode}`, this.loc(m.from), this.loc(m.to), m.mode);
  }

  /** Approximate km for a journey: along the route on the ground, as the crow flies through the air. */
  moveKm(m: Move): number {
    if (airborne(m)) {
      const a = this.d.content.locations.get(m.from)!, b = this.d.content.locations.get(m.to)!;
      return haversineKm(a.lon, a.lat, b.lon, b.lat);
    }
    return polylineKm(this.route(m).pts);
  }

  /** Total km a character has travelled up to and including event i. */
  travelledKm(char: string, i: number): number {
    let km = 0;
    for (let k = 0; k <= i; k++) for (const m of this.events[k].moves ?? []) if (m.char === char) km += this.moveKm(m);
    return km;
  }

  private buildRoute(b: NonNullable<StoryEvent['build']>): Route {
    return this.d.paths.route(`${b.from}>${b.to}:bridge`, this.loc(b.from), this.loc(b.to), 'bridge');
  }

  private snapshot(i: number): Snapshot {
    const pos = new Map<string, string>();
    const trails = new Map<string, Trail[]>();
    const bridges: Point[][] = [];
    for (let k = 0; k <= i; k++) {
      const e = this.events[k];
      if (e.build) bridges.push(this.buildRoute(e.build).pts);
      applyOps(e, pos, m => {
        const list = trails.get(m.char) ?? [];
        list.push({ pts: this.route(m).pts, dashed: airborne(m) });
        trails.set(m.char, list);
      });
    }
    return { pos, trails, bridges };
  }

  /** Snap tokens, trails and fog to a snapshot (no animation). */
  /**
   * Landing backdrop: draw every journey of the whole epic (trails, the Setu) with no fog and no figures,
   * without changing the story position, the card or the URL. Any later goTo() restores normal state.
   */
  showOverview(): void {
    const s = this.snapshot(this.events.length - 1);
    const { tokens, fog } = this.d;
    tokens.hideAllExcept(new Set());
    tokens.setTrails(s.trails, s.bridges);
    tokens.setCarry(null);
    tokens.setPushpaka(null);
    this.d.sparkles.setAura(null);
    this.d.fx.setScene(null);
    this.d.fx.setHeads(null);
    fog.visible = false;
  }

  private apply(s: Snapshot): void {
    const { tokens, fog } = this.d;
    const slots = this.slots(s.pos);
    for (const [id, at] of s.pos) tokens.pose(id, this.loc(at), slots.get(id)!);
    tokens.hideAllExcept(new Set(s.pos.keys()));
    tokens.setTrails(s.trails, s.bridges);
    tokens.setCarry(this.events[this.index]?.carry?.char ?? null);
    tokens.setPushpaka(null);
    const cur = this.events[this.index];
    this.d.sparkles.setAura((cur?.magic || cur?.celebrate) ? [this.loc(cur.location)] : null);
    this.d.fx.setHeads(null);
    this.d.fx.setScene(cur ? this.loc(cur.location) : null, cur?.fx ?? null, !!cur?.celebrate);

    fog.clear();
    for (let k = 0; k <= this.index; k++) {
      const e = this.events[k];
      fog.reveal(this.loc(e.location), REVEAL_AT_LOCATION);
      for (const m of e.moves ?? []) fog.revealAlong(this.route(m).pts, REVEAL_ALONG_PATH);
      if (e.build) fog.revealAlong(this.buildRoute(e.build).pts, REVEAL_ALONG_PATH);
    }
    fog.commit();
  }

  /** Screen slot for each token, grouping tokens that share a location (stable order). */
  private slots(pos: Map<string, string>): Map<string, Point> {
    const order = [...this.d.content.characters.keys()];
    const byLoc = new Map<string, string[]>();
    for (const [id, at] of pos) byLoc.set(at, [...(byLoc.get(at) ?? []), id]);
    const out = new Map<string, Point>();
    for (const ids of byLoc.values()) {
      ids.sort((a, b) => order.indexOf(a) - order.indexOf(b));
      const offs = slotOffsets(ids.map(id => this.d.tokens.widthOf(id)));
      ids.forEach((id, k) => out.set(id, offs[k]));
    }
    return out;
  }

  // ---------- animation ----------
  private async animateStep(e: StoryEvent, gen: number): Promise<void> {
    const { tokens, fog } = this.d;
    const before = this.snapshot(this.index - 1);
    const after = this.snapshot(this.index);
    const slotsBefore = this.slots(before.pos);
    const slotsAfter = this.slots(after.pos);

    // newly placed tokens fade in at their spot
    for (const p of e.place ?? []) tokens.pose(p.char, this.loc(p.at), slotsAfter.get(p.char)!, 0);
    tokens.setCarry(e.carry?.char ?? null);
    const { sparkles, fx } = this.d;
    sparkles.setAura(null);
    fx.setScene(null);
    if (e.magic || e.celebrate) sparkles.burst(this.loc(e.location), 24, 40);

    fog.reveal(this.loc(e.location), REVEAL_AT_LOCATION);
    fog.commit();
    const cam = this.frame(this.index, 900);

    // 1) construction (e.g. the Setu) is laid down first
    if (e.build) {
      const r = this.buildRoute(e.build);
      await wait(350);
      if (gen !== this.gen) return;
      await tween(clamp(r.length / (SPEED * 0.5), 2200, 5000), t => {
        if (gen !== this.gen) return;
        tokens.setLiveBridge(r.upTo(t));
        if (e.magic && Math.random() < 0.5) sparkles.burst(r.at(t), 1, 14);
        fog.revealAlong([r.at(t)], REVEAL_ALONG_PATH);
        fog.commit();
      }, linear).done;
      if (gen !== this.gen) return;
    }

    // 2) journeys
    const moves = (e.moves ?? []).map(m => ({ m, r: this.route(m) }));
    const longest = Math.max(0, ...moves.map(x => x.r.length));
    const ms = moves.length ? clamp(longest / SPEED, 1400, 4800) : 400;
    const vimanaLead = moves.find(x => x.m.mode === 'flight' && (x.m.char === 'rama' || x.m.char === 'ravana'));
    // one glowing head per distinct route (a party travelling together shares one)
    const heads = [...new Map(moves.filter(x => x.r.length).map(x => [`${x.m.from}>${x.m.to}:${x.m.mode}`, x.r])).values()];
    if (!moves.length) fx.ripple(this.loc(e.location));

    if (moves.length && !e.build) await wait(350); // let the camera start moving first
    if (gen !== this.gen) return;

    await tween(ms, t => {
      if (gen !== this.gen) return;
      for (const p of e.place ?? []) tokens.pose(p.char, this.loc(p.at), slotsAfter.get(p.char)!, Math.min(1, t * 2));
      for (const { m, r } of moves) {
        const k = r.length ? t : 1;
        const s0 = slotsBefore.get(m.char) ?? { x: 0, y: 0 }, s1 = slotsAfter.get(m.char) ?? s0;
        const onVimana = !!vimanaLead && m.mode === 'flight';
        const lift = airborne(m) && !onVimana ? 1 + 0.6 * Math.sin(Math.PI * k) : 1;
        const alpha = onVimana ? Math.max(0, 1 - t / 0.15, (t - 0.85) / 0.15) : 1;
        tokens.pose(m.char, r.at(k), { x: s0.x + (s1.x - s0.x) * k, y: s0.y + (s1.y - s0.y) * k }, alpha, lift);
        tokens.setLive(m.char, r.upTo(k), airborne(m));
        fog.revealAlong([r.at(k)], REVEAL_ALONG_PATH);
        if ((e.magic || (vimanaLead && m === vimanaLead.m)) && Math.random() < 0.45) sparkles.burst(r.at(k), 1, 18);
      }
      if (vimanaLead) {
        const { r } = vimanaLead;
        const p0 = r.at(Math.max(0, t - 0.02)), p1 = r.at(Math.min(1, t + 0.02));
        const lift = 1 + 0.65 * Math.sin(Math.PI * t);
        const alpha = Math.min(1, t / 0.15, (1 - t) / 0.15);
        tokens.setPushpaka(r.at(t), { x: p1.x - p0.x, y: p1.y - p0.y }, lift, alpha);
      }
      fx.setHeads(heads.map(r => r.at(t)));
      fog.commit();
    }, moves.length ? undefined : linear).done;
    fx.setHeads(null);
    if (gen !== this.gen) return;
    tokens.setPushpaka(null);
    // arrival: rings of light where journeys end, then the place's atmosphere
    for (const r of heads) fx.ripple(r.at(1));
    fx.setScene(this.loc(e.location), e.fx ?? null, !!e.celebrate);

    // tokens that stay put but share a location with arrivals slide into their new slot
    for (const [id, at] of after.pos) {
      if (moves.some(x => x.m.char === id) || (e.place ?? []).some(p => p.char === id)) continue;
      tokens.pose(id, this.loc(at), slotsAfter.get(id)!);
    }

    if (e.exit?.length && !reducedMotion) {
      await tween(600, t => {
        for (const id of e.exit!) {
          const at = before.pos.get(id) ?? after.pos.get(id);
          if (at) tokens.pose(id, this.loc(at), slotsBefore.get(id) ?? { x: 0, y: 0 }, 1 - t);
        }
      }).done;
    }
    await cam;
  }

  /** Frame event i: its location plus any journeys/builds in it. Intro frames the whole subcontinent. */
  private frame(i: number, ms: number): Promise<void> {
    const { camera } = this.d;
    const e = this.events[i];
    if (!e) {
      const a = lonLatToPixel(66.5, 38.6), b = lonLatToPixel(97.5, 5);
      return camera.flyToRect(a.x, a.y, b.x, b.y, ms, 0.1, 1);
    }
    const pts = [
      this.loc(e.location),
      ...(e.moves ?? []).flatMap(m => this.route(m).pts),
      ...(e.place ?? []).map(p => this.loc(p.at)),
      ...(e.build ? this.buildRoute(e.build).pts : []),
    ];
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const pad = 70;
    return camera.flyToRect(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, ms, 0.3, 1.6);
  }
}

/** Apply an event's token ops to a position map. */
function applyOps(e: StoryEvent, pos: Map<string, string>, onMove: (m: Move) => void): void {
  for (const p of e.place ?? []) pos.set(p.char, p.at);
  for (const m of e.moves ?? []) { onMove(m); pos.set(m.char, m.to); }
  for (const id of e.exit ?? []) pos.delete(id);
}

/** Autoplay pause after an event: enough time to read its card. */
function readingTime(e: StoryEvent): number {
  const chars = e.text.length + e.significance.length;
  return clamp(2500 + chars * 22, 5000, 14000);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
