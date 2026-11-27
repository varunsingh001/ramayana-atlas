import type { StoryEngine } from '../story/engine.ts';
import type { Content } from '../story/content.ts';
import { fmt, txEvent, txKanda, ui } from '../i18n/i18n.ts';

// One warm colour per Kanda, light → deep as the story darkens and resolves.
const KANDA_COLOR: Record<string, string> = {
  bala: '#f6c85f', ayodhya: '#f0a14a', aranya: '#5fae6a', kishkindha: '#c58a4a',
  sundara: '#e4572e', yuddha: '#c0392b', uttara: '#8e7cc3',
};

/**
 * Kanda-segmented timeline: each Kanda is a segment sized by its number of events. Click or drag to
 * scrub (jumps without animation), hover for the event title, arrow keys via the global handler.
 */
export class Timeline {
  private root = document.getElementById('timeline')!;
  private segsEl = document.getElementById('tl-segs')!;
  private thumb = document.getElementById('tl-thumb')!;
  private tip = document.getElementById('tl-tip')!;
  private kandaLabel = document.getElementById('tl-kanda')!;
  private segs: { kanda: string; first: number; count: number; fill: HTMLElement; el: HTMLElement }[] = [];
  private dragging = false;
  private content: Content;
  private engine: StoryEngine;

  constructor(content: Content, engine: StoryEngine) {
    this.content = content;
    this.engine = engine;
    const events = content.events;
    for (const k of content.kandas) {
      const idx = events.map((e, i) => (e.kanda === k.id ? i : -1)).filter(i => i >= 0);
      if (!idx.length) continue;
      const el = document.createElement('div');
      el.className = 'seg';
      el.style.flex = String(idx.length);
      el.style.setProperty('--kc', KANDA_COLOR[k.id] ?? '#ffb347');
      const fill = document.createElement('div');
      fill.className = 'fill';
      el.append(fill);
      this.segsEl.append(el);
      this.segs.push({ kanda: k.id, first: idx[0], count: idx.length, fill, el });
    }
    this.root.setAttribute('aria-valuemax', String(events.length));

    this.root.addEventListener('pointerdown', e => {
      this.dragging = true;
      this.root.setPointerCapture(e.pointerId);
      engine.pause();
      this.jumpTo(this.indexAt(e.clientX));
    });
    this.root.addEventListener('pointermove', e => {
      const i = this.indexAt(e.clientX);
      if (this.dragging) this.jumpTo(i);
      if (e.pointerType === 'mouse' || this.dragging) this.showTip(i, e.clientX);
    });
    const end = () => { this.dragging = false; this.tip.hidden = true; };
    this.root.addEventListener('pointerup', end);
    this.root.addEventListener('pointercancel', end);
    this.root.addEventListener('pointerleave', () => { if (!this.dragging) this.tip.hidden = true; });
  }

  render(): void {
    const i = this.engine.index, n = this.content.events.length;
    for (const s of this.segs) {
      const done = Math.max(0, Math.min(s.count, i + 1 - s.first));
      s.fill.style.width = `${(done / s.count) * 100}%`;
      s.el.classList.toggle('current', i >= s.first && i < s.first + s.count);
    }
    this.thumb.style.left = `${this.xForIndex(i)}%`;
    const cur = this.engine.current;
    const rawKanda = cur ? this.content.kandas.find(k => k.id === cur.kanda) : null;
    const kanda = rawKanda ? txKanda(rawKanda) : null;
    const u = ui();
    this.kandaLabel.textContent = kanda ? `${kanda.name} · ${kanda.meaning}` : u.prologue;
    this.root.setAttribute('aria-valuenow', String(i + 1));
    this.root.setAttribute('aria-valuetext', cur ? fmt(u.timelineEvent, { i: i + 1, n, title: txEvent(cur).title }) : u.timelineStart);
  }

  private jumpTo(i: number): void {
    if (i !== this.engine.index) void this.engine.goTo(i, false);
  }

  /** Event index under a screen x, accounting for the gaps between segments. */
  private indexAt(clientX: number): number {
    for (const s of this.segs) {
      const r = s.el.getBoundingClientRect();
      if (clientX <= r.right + 1.5) {
        const f = Math.max(0, Math.min(0.999, (clientX - r.left) / r.width));
        return s.first + Math.floor(f * s.count);
      }
    }
    return this.content.events.length - 1;
  }

  /** Thumb position (% of the timeline width) for event i: the middle of its slot. */
  private xForIndex(i: number): number {
    if (i < 0) return 0;
    const root = this.root.getBoundingClientRect();
    const s = this.segs.find(s => i >= s.first && i < s.first + s.count);
    if (!s || !root.width) return 0;
    const r = s.el.getBoundingClientRect();
    return ((r.left - root.left + ((i - s.first + 0.5) / s.count) * r.width) / root.width) * 100;
  }

  private showTip(i: number, clientX: number): void {
    const e = this.content.events[i];
    if (!e) return;
    const root = this.root.getBoundingClientRect();
    this.tip.replaceChildren();
    const b = document.createElement('b');
    b.textContent = String(e.order);
    this.tip.append(b, document.createTextNode(txEvent(e).title));
    this.tip.hidden = false;
    const half = Math.min(120, this.tip.offsetWidth / 2);
    const x = Math.max(half, Math.min(root.width - half, clientX - root.left));
    this.tip.style.left = `${x}px`;
  }
}
