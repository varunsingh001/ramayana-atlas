import { lonLatToPixel, type Point } from '../hex.ts';
import type { Camera } from '../camera.ts';
import type { StoryEngine } from '../story/engine.ts';
import type { Content, Location } from '../story/content.ts';
import type { TerrainInfo } from '../map/terrainInfo.ts';
import { placeFigure } from './placeImage.ts';
import { fmt, txEvent, txKanda, txLoc, ui } from '../i18n/i18n.ts';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Details popup for a clicked place or terrain tile; anchored to a world point and follows the map. */
export class PlacePopup {
  private box = document.getElementById('place-pop')!;
  private anchor: Point | null = null;
  private lastRender: (() => void) | null = null;
  private content: Content;
  private engine: StoryEngine;
  private camera: Camera;

  constructor(content: Content, engine: StoryEngine, camera: Camera) {
    this.content = content;
    this.engine = engine;
    this.camera = camera;
    window.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
  }

  get isOpen(): boolean { return this.anchor !== null; }

  refresh(): void { if (this.isOpen) this.lastRender?.(); }

  /** Details of a story location, with links to its events. */
  open(loc: Location): void {
    this.lastRender = () => this.open(loc);
    const { content } = this;
    const u = ui();
    const tloc = txLoc(loc);
    const meta = el('div', 'meta');
    meta.append(el('span', '', `${tloc.modern} `), el('span', `conf ${loc.confidence}`, u.confidence[loc.confidence]));

    const parts: HTMLElement[] = [meta];
    if (tloc.image) parts.push(placeFigure(tloc.image));
    parts.push(el('p', 'note', tloc.note));
    if (tloc.alt?.length) parts.push(el('p', 'alt', fmt(u.otherTraditionsPopup, { list: tloc.alt.join('; ') })));

    const here = content.events.map((e, i) => ({ e, i })).filter(({ e }) => e.location === loc.id);
    if (here.length) {
      parts.push(el('div', 'sub', u.inStory));
      const list = el('ul', 'events');
      for (const { e, i } of here) {
        const rk = content.kandas.find(k => k.id === e.kanda);
        const kanda = rk ? txKanda(rk).name : e.kanda;
        const b = el('button', '', txEvent(e).title);
        b.prepend(el('span', 'num', `${e.order}`));
        b.append(el('span', 'k', kanda));
        b.onclick = () => { this.close(); this.engine.pause(); void this.engine.goTo(i, false); };
        const li = el('li');
        li.append(b);
        list.append(li);
      }
      parts.push(list);
    } else {
      parts.push(el('p', 'alt', u.notYetOnMap));
    }
    this.show(tloc.name, parts, lonLatToPixel(loc.lon, loc.lat), 'place');
  }

  /** Description of a terrain tile. */
  openTerrain(info: TerrainInfo | (() => TerrainInfo), at: Point): void {
    const get = typeof info === 'function' ? info : () => info;
    this.lastRender = () => this.openTerrain(get, at);
    const resolved = get();
    const facts = el('ul', 'facts');
    for (const f of resolved.facts) facts.append(el('li', '', f));
    this.show(resolved.title, [el('p', 'note', resolved.about), facts], at, 'terrain');
  }

  close(): void {
    if (!this.anchor) return;
    this.anchor = null;
    this.lastRender = null;
    this.box.hidden = true;
  }

  /** Re-anchor to the map point (call every frame while open). */
  update(): void {
    if (!this.anchor || window.matchMedia('(max-width: 760px)').matches) return; // mobile: CSS bottom sheet
    const s = this.camera.toScreen(this.anchor.x, this.anchor.y);
    const w = this.box.offsetWidth, h = this.box.offsetHeight;
    const maxX = window.innerWidth - this.camera.insets.right - w - 8;
    let x = s.x + 16, y = s.y - 24;
    if (x > maxX) x = s.x - w - 16; // flip to the left of the anchor
    x = Math.max(8, Math.min(x, maxX));
    y = Math.max(8, Math.min(y, window.innerHeight - h - 80));
    this.box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  private show(title: string, body: HTMLElement[], anchor: Point, kind: 'place' | 'terrain'): void {
    const close = el('button', 'close', '×');
    close.setAttribute('aria-label', ui().close);
    close.onclick = () => this.close();
    const head = el('div', 'head');
    head.append(el('h3', '', title), close);
    this.box.dataset.kind = kind;
    this.box.replaceChildren(head, ...body);
    this.box.hidden = false;
    this.anchor = anchor;
    this.update();
  }
}
