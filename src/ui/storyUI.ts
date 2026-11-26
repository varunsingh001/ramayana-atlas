import type { Camera } from '../camera.ts';
import type { StoryEngine } from '../story/engine.ts';
import type { Content, StoryEvent } from '../story/content.ts';
import { formatKm } from '../geo.ts';
import { placeFigure } from './placeImage.ts';
import { Timeline } from './timeline.ts';

const CONFIDENCE_LABEL = { 'widely-accepted': 'widely accepted', traditional: 'traditional site', speculative: 'speculative' } as const;
const MODE_LABEL = { walk: 'on foot', chariot: 'by chariot', boat: 'by boat', flight: 'through the air', leap: 'in a single leap', bridge: 'across the Setu' } as const;

/** Builds a DOM element; text is always set via textContent (never parsed as HTML). */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class StoryUI {
  private card = document.getElementById('card')!;
  private counter = document.getElementById('counter')!;
  private controls = document.getElementById('controls')!;
  private pathsMenu = document.getElementById('paths-menu')!;
  private followBox = document.getElementById('follow')!;
  private followText = document.getElementById('follow-text')!;
  private timeline: Timeline;
  private btn = {
    paths: document.getElementById('btn-paths') as HTMLButtonElement,
    first: document.getElementById('btn-first') as HTMLButtonElement,
    prev: document.getElementById('btn-prev') as HTMLButtonElement,
    play: document.getElementById('btn-play') as HTMLButtonElement,
    next: document.getElementById('btn-next') as HTMLButtonElement,
    fog: document.getElementById('btn-fog') as HTMLButtonElement,
    card: document.getElementById('btn-card') as HTMLButtonElement,
  };
  private lastIndex = NaN;
  private lastFocus: string | null = null;
  private content: Content;
  private engine: StoryEngine;
  private camera: Camera;

  constructor(content: Content, engine: StoryEngine, camera: Camera) {
    this.content = content;
    this.engine = engine;
    this.camera = camera;
    this.btn.first.onclick = () => engine.first();
    this.btn.prev.onclick = () => engine.prev();
    this.btn.play.onclick = () => engine.togglePlay();
    this.btn.next.onclick = () => { engine.pause(); engine.next(); };
    this.btn.fog.onclick = () => engine.setFog(!engine.fogEnabled);
    this.btn.card.onclick = () => {
      const hidden = document.body.classList.toggle('card-hidden');
      this.btn.card.setAttribute('aria-pressed', String(!hidden));
      this.btn.card.title = hidden ? 'Show the story card' : 'Hide the story card';
      this.updateInsets();
      engine.reframe();
    };

    this.timeline = new Timeline(content, engine);

    // Paths menu: follow one character's journey
    this.btn.paths.onclick = e => { e.stopPropagation(); this.togglePaths(); };
    document.addEventListener('click', e => {
      if (!this.pathsMenu.hidden && !(e.target instanceof Node && this.pathsMenu.contains(e.target))) this.togglePaths(false);
    });
    document.getElementById('follow-close')!.onclick = () => engine.follow(null);

    // keep CSS in sync with the control bar's real height (card and popups sit above it)
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--controls-h', `${this.controls.offsetHeight}px`);
      this.updateInsets();
    }).observe(this.controls);

    // arrow keys move between menu items
    this.pathsMenu.addEventListener('keydown', e => {
      const items = [...this.pathsMenu.querySelectorAll('button')];
      const k = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[(k + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      }
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !this.pathsMenu.hidden) { this.togglePaths(false); this.btn.paths.focus(); return; }
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog[open], #paths-menu')) return;
      if (e.key === 'ArrowRight') { engine.pause(); engine.next(); }
      else if (e.key === 'ArrowLeft') engine.prev();
      else if (e.key === ' ') { e.preventDefault(); engine.togglePlay(); }
      else if (e.key === 'Home') engine.first();
      else if (e.key === 'End') engine.last();
      else return;
    });
    window.addEventListener('resize', () => { this.updateInsets(); engine.reframe(); });
    engine.onChange(() => this.render());
    this.render();
  }

  private render(): void {
    const { engine } = this;
    const i = engine.index, n = engine.events.length;
    if (i !== this.lastIndex || engine.focus !== this.lastFocus) {
      const scroll = i === this.lastIndex ? this.card.scrollTop : 0;
      const firstRender = Number.isNaN(this.lastIndex); // before main.ts has read the incoming #event= link
      this.lastIndex = i;
      this.lastFocus = engine.focus;
      this.card.replaceChildren(...(engine.current ? this.eventCard(engine.current) : this.introCard()));
      this.card.scrollTop = scroll;
      // shareable link to this moment (replaceState: don't flood the back button)
      const hash = engine.current ? `#event=${engine.current.id}` : '';
      if (!firstRender && location.hash !== hash && !location.hash.startsWith('#@')) history.replaceState(null, '', hash || location.pathname + location.search);
    }
    this.counter.textContent = `${i + 1} / ${n}`;
    this.timeline.render();
    this.renderFollow();
    if (!this.pathsMenu.hidden) this.renderPaths();
    this.btn.first.disabled = this.btn.prev.disabled = i < 0;
    this.btn.next.disabled = engine.isLast;
    this.btn.play.setAttribute('aria-label', engine.playing ? 'Pause' : 'Play');
    this.btn.play.classList.toggle('playing', engine.playing);
    this.btn.fog.setAttribute('aria-pressed', String(engine.fogEnabled));
    this.updateInsets();
  }

  private togglePaths(open = this.pathsMenu.hidden): void {
    this.pathsMenu.hidden = !open;
    this.btn.paths.setAttribute('aria-expanded', String(open));
    if (open) {
      this.renderPaths();
      (this.pathsMenu.querySelector('[aria-checked="true"]') as HTMLElement | null ?? this.pathsMenu.querySelector('button'))?.focus();
    }
  }

  private renderPaths(): void {
    const { engine, content } = this;
    const item = (id: string | null, label: string, color: string | null, km: string) => {
      const b = el('button');
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(engine.focus === id));
      const dot = el('span', 'dot');
      if (color) dot.style.setProperty('--dot', color); else dot.style.visibility = 'hidden';
      b.append(dot, el('span', '', label), el('span', 'km', km));
      b.onclick = () => { this.togglePaths(false); engine.follow(id); };
      return b;
    };
    const items: HTMLElement[] = [item(null, "Everyone", null, "")];
    for (const c of content.characters.values()) {
      if (!c.token || !engine.hasAppeared(c.id)) continue;
      const km = engine.travelledKm(c.id, engine.index);
      items.push(item(c.id, c.name, c.color ?? null, km > 0 ? formatKm(km) : ''));
    }
    if (items.length === 1) items.push(el('div', 'none', 'Start the story to follow its characters.'));
    this.pathsMenu.replaceChildren(...items);
  }

  private renderFollow(): void {
    const id = this.engine.focus;
    this.followBox.hidden = !id;
    this.btn.paths.classList.toggle('on', !!id);
    if (!id) return;
    const c = this.content.characters.get(id)!;
    const km = this.engine.travelledKm(id, this.engine.index);
    this.followText.textContent = `Following ${c.name}${km > 0 ? ` · ${formatKm(km)} so far` : ''}`;
    this.followBox.style.setProperty('--dot', c.color ?? '');
  }

  /** Tell the camera which part of the screen the card covers. */
  private updateInsets(): void {
    const mobile = window.matchMedia('(max-width: 760px)').matches;
    if (document.body.classList.contains('card-hidden')) {
      const c = this.controls.getBoundingClientRect();
      this.camera.insets = { right: 0, bottom: mobile ? Math.max(0, window.innerHeight - c.top) : 0 };
      return;
    }
    const r = this.card.getBoundingClientRect();
    this.camera.insets = mobile
      ? { right: 0, bottom: Math.max(0, window.innerHeight - r.top) }
      : { right: Math.max(0, window.innerWidth - r.left + 8), bottom: 0 };
  }

  private introCard(): HTMLElement[] {
    const begin = el('button', 'begin', 'Begin the journey');
    begin.onclick = () => this.engine.play();
    const total = this.content.events.length;
    return [
      el('h2', '', 'Ramayana Yatra'),
      el('p', 'text', 'Follow Rama, Sita and Lakshmana across the map of Bharata: from Ayodhya on the Sarayu, through the forests of Dandaka, to Lanka across the sea. Each step of the story happens at a real place you can explore.'),
      begin,
      el('p', 'hint', `${total} events across six Kandas. Use ← → to step, Space to play or pause, or drag along the timeline. Click any place or patch of land to learn about it; Paths follows one character's journey.`),
      el('p', 'src', 'Places follow living tradition and are marked by confidence. The text gives an order of events, not calendar dates. Primary source: the Valmiki Ramayana.'),
    ];
  }

  private eventCard(e: StoryEvent): HTMLElement[] {
    const { content } = this;
    const kanda = content.kandas.find(k => k.id === e.kanda);
    const loc = content.locations.get(e.location)!;
    const out: HTMLElement[] = [];

    out.push(el('div', 'kanda', kanda ? `${kanda.name} · ${kanda.meaning}` : e.kanda));
    out.push(el('h2', '', e.title));

    const place = el('div', 'place');
    place.append(el('strong', '', loc.name), el('span', '', ` — ${loc.modern} `), el('span', `conf ${loc.confidence}`, CONFIDENCE_LABEL[loc.confidence]));
    out.push(place);

    // journeys, grouped by (from, to, mode), with approximate distance
    const groups = new Map<string, { names: string[]; km: number }>();
    for (const m of e.moves ?? []) {
      const k = `${m.from}|${m.to}|${m.mode}`;
      const g = groups.get(k) ?? { names: [], km: this.engine.moveKm(m) };
      g.names.push(content.characters.get(m.char)?.name ?? m.char);
      groups.set(k, g);
    }
    for (const [k, { names, km }] of groups) {
      const [from, , mode] = k.split('|');
      const line = el('div', 'journey', `${names.join(', ')} ${names.length === 1 ? 'travels' : 'travel'} ${MODE_LABEL[mode as keyof typeof MODE_LABEL]} from ${content.locations.get(from)?.name ?? from} `);
      line.append(el('span', 'km', formatKm(km)));
      out.push(line);
    }

    const photo = e.image ?? loc.image;
    if (photo) out.push(placeFigure(photo));
    out.push(el('p', 'text', e.text));
    const why = el('p', 'why');
    why.append(el('strong', '', 'Why it matters: '), document.createTextNode(e.significance));
    out.push(why);

    const chips = el('div', 'chips');
    for (const id of e.present) {
      const c = content.characters.get(id);
      if (!c) continue;
      const chip = el('span', 'chip', c.name);
      chip.title = c.role;
      if (c.color) chip.style.setProperty('--dot', c.color);
      else chip.classList.add('plain');
      chips.append(chip);
    }
    out.push(chips);

    if (loc.alt?.length) out.push(el('p', 'alt', `Other traditions place this at: ${loc.alt.join('; ')}.`));
    out.push(el('p', 'src', `Valmiki Ramayana · ${e.source}`));
    const who = this.content.characters.get(this.engine.focus ?? 'rama')!;
    const whoKm = this.engine.travelledKm(who.id, this.engine.index);
    if (whoKm > 0) out.push(el('p', 'total', `${who.name} has travelled ${formatKm(whoKm)} so far`));
    if (this.engine.isLast) out.push(el('p', 'hint', 'Here the Yuddha Kanda ends. The Uttara Kanda (Sita in Valmiki\'s hermitage, Lava and Kusha) may be added later. Press ⏮ to journey again.'));
    return out;
  }
}
