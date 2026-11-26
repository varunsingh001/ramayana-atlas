import { lonLatToPixel } from '../hex.ts';
import type { Camera } from '../camera.ts';
import type { StoryEngine } from '../story/engine.ts';
import type { Content, Location } from '../story/content.ts';

const CONFIDENCE_LABEL = { 'widely-accepted': 'widely accepted', traditional: 'traditional site', speculative: 'speculative' } as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Details popup for a clicked location; anchored to the pin and follows the map. */
export class PlacePopup {
  private box = document.getElementById('place-pop')!;
  private loc: Location | null = null;
  private content: Content;
  private engine: StoryEngine;
  private camera: Camera;

  constructor(content: Content, engine: StoryEngine, camera: Camera) {
    this.content = content;
    this.engine = engine;
    this.camera = camera;
    window.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
  }

  get isOpen(): boolean { return this.loc !== null; }

  open(loc: Location): void {
    this.loc = loc;
    const { content } = this;
    const close = el('button', 'close', '×');
    close.setAttribute('aria-label', 'Close');
    close.onclick = () => this.close();

    const head = el('div', 'head');
    head.append(el('h3', '', loc.name), close);
    const meta = el('div', 'meta');
    meta.append(el('span', '', `${loc.modern} `), el('span', `conf ${loc.confidence}`, CONFIDENCE_LABEL[loc.confidence]));

    const parts: HTMLElement[] = [head, meta, el('p', 'note', loc.note)];
    if (loc.alt?.length) parts.push(el('p', 'alt', `Other traditions: ${loc.alt.join('; ')}.`));

    const here = content.events.map((e, i) => ({ e, i })).filter(({ e }) => e.location === loc.id);
    if (here.length) {
      parts.push(el('div', 'sub', 'In the story'));
      const list = el('ul', 'events');
      for (const { e, i } of here) {
        const kanda = content.kandas.find(k => k.id === e.kanda)?.name ?? e.kanda;
        const b = el('button', '', e.title);
        b.prepend(el('span', 'num', `${e.order}`));
        b.append(el('span', 'k', kanda));
        b.onclick = () => { this.close(); this.engine.pause(); void this.engine.goTo(i, false); };
        const li = el('li');
        li.append(b);
        list.append(li);
      }
      parts.push(list);
    } else {
      parts.push(el('p', 'alt', 'This place appears later in the story — coming in the next chapters.'));
    }

    this.box.replaceChildren(...parts);
    this.box.hidden = false;
    this.update();
    close.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.loc) return;
    this.loc = null;
    this.box.hidden = true;
  }

  /** Re-anchor to the pin (call every frame while open). */
  update(): void {
    if (!this.loc || window.matchMedia('(max-width: 760px)').matches) return; // mobile: CSS bottom sheet
    const p = lonLatToPixel(this.loc.lon, this.loc.lat);
    const s = this.camera.toScreen(p.x, p.y);
    const w = this.box.offsetWidth, h = this.box.offsetHeight;
    const maxX = window.innerWidth - this.camera.insets.right - w - 8;
    let x = s.x + 16, y = s.y - 24;
    if (x > maxX) x = s.x - w - 16;            // flip to the left of the pin
    x = Math.max(8, Math.min(x, maxX));
    y = Math.max(8, Math.min(y, window.innerHeight - h - 80));
    this.box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
}
