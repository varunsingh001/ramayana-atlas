import type { Camera } from '../camera.ts';
import type { Narrator } from '../audio/narrator.ts';
import type { StoryEngine } from '../story/engine.ts';
import type { Content, StoryEvent } from '../story/content.ts';
import { formatKm } from '../geo.ts';
import { fmt, getLang, onLangChange, txChar, txEvent, txKanda, txLoc, ui } from '../i18n/i18n.ts';
import { placeFigure } from './placeImage.ts';
import { makeShareRow, publicOrigin } from './share.ts';
import { Timeline } from './timeline.ts';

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
    audio: document.getElementById('btn-audio') as HTMLButtonElement,
    fog: document.getElementById('btn-fog') as HTMLButtonElement,
    card: document.getElementById('btn-card') as HTMLButtonElement,
  };
  private lastIndex = NaN;
  private lastFocus: string | null = null;
  private content: Content;
  private engine: StoryEngine;
  private camera: Camera;
  private narrator: Narrator;

  constructor(content: Content, engine: StoryEngine, camera: Camera, narrator: Narrator) {
    this.content = content;
    this.engine = engine;
    this.camera = camera;
    this.narrator = narrator;
    this.btn.first.onclick = () => engine.first();
    this.btn.prev.onclick = () => engine.prev();
    this.btn.play.onclick = () => engine.togglePlay();
    this.btn.next.onclick = () => { engine.pause(); engine.next(); };
    this.btn.audio.onclick = () => narrator.setEnabled(!narrator.enabled, engine.current?.id ?? 'intro');
    this.btn.fog.onclick = () => engine.setFog(!engine.fogEnabled);
    this.btn.card.onclick = () => {
      const hidden = document.body.classList.toggle('card-hidden');
      if (!hidden) document.body.classList.remove('card-peek');
      this.btn.card.setAttribute('aria-pressed', String(!hidden));
      this.btn.card.title = hidden ? ui().cardShow : ui().cardHide;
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
    new ResizeObserver(() => this.updateInsets()).observe(this.card);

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
      else if (e.key === 'm' || e.key === 'M') narrator.setEnabled(!narrator.enabled, engine.current?.id ?? 'intro');
      else return;
    });
    window.addEventListener('resize', () => { this.updateInsets(); engine.reframe(); });
    engine.onChange(() => this.render());
    narrator.onChange(() => this.syncAudioBtn());
    onLangChange(() => {
      this.syncChrome();
      this.render(true);
      if (narrator.enabled) narrator.play(engine.current?.id ?? 'intro');
    });
    this.syncChrome();
    this.render();
  }

  private syncAudioBtn(): void {
    const on = this.narrator.enabled;
    const label = on ? ui().audioOn : ui().audioOff;
    this.btn.audio.setAttribute('aria-pressed', String(on));
    this.btn.audio.setAttribute('aria-label', label);
    this.btn.audio.title = label;
  }

  private syncChrome(): void {
    const u = ui();
    if (!/^\/(?:(?:en|hi)\/)?stop\//.test(location.pathname)) document.title = u.docTitle;
    document.getElementById('title')!.textContent = u.appTitle;
    const homeBtn = document.getElementById('btn-home')!;
    homeBtn.setAttribute('aria-label', u.homeBtn);
    homeBtn.title = u.homeBtn;
    const homeSpan = homeBtn.querySelector('span');
    if (homeSpan) homeSpan.textContent = u.homeBtn;
    document.getElementById('btn-about')!.textContent = u.aboutBtn;
    const langBtn = document.getElementById('btn-lang')!;
    langBtn.textContent = u.langSwitchBtn;
    langBtn.setAttribute('aria-label', u.langSwitchLabel);
    this.controls.setAttribute('aria-label', u.controlsLabel);
    document.getElementById('timeline')!.setAttribute('aria-label', u.timelineLabel);
    this.btn.first.setAttribute('aria-label', u.firstBtn);
    this.btn.prev.setAttribute('aria-label', u.prevBtn);
    this.btn.next.setAttribute('aria-label', u.nextBtn);
    this.syncAudioBtn();
    this.btn.paths.textContent = u.pathsBtn;
    this.btn.paths.title = u.pathsTitle;
    this.btn.fog.textContent = u.fogBtn;
    this.btn.fog.title = u.fogTitle;
    this.btn.card.textContent = u.cardBtn;
    this.btn.card.title = document.body.classList.contains('card-hidden') ? u.cardShow : u.cardHide;
    document.getElementById('follow-close')!.setAttribute('aria-label', u.stopFollowing);
    const setBtn = (id: string, text: string) => { const b = document.getElementById(id)!; b.setAttribute('aria-label', text); b.title = text; };
    setBtn('zoom-in', u.zoomIn);
    setBtn('zoom-out', u.zoomOut);
    setBtn('zoom-fit', u.zoomFit);
    document.getElementById('hint')!.textContent = u.hint;
    document.getElementById('place-pop')!.setAttribute('aria-label', u.aboutPopupTitle);
  }

  private render(force = false): void {
    const { engine } = this;
    const i = engine.index, n = engine.events.length;
    if (force || i !== this.lastIndex || engine.focus !== this.lastFocus) {
      const scroll = i === this.lastIndex ? this.card.scrollTop : 0;
      const firstRender = Number.isNaN(this.lastIndex); // before main.ts has read the incoming #event= link
      this.lastIndex = i;
      this.lastFocus = engine.focus;
      this.card.replaceChildren(...(engine.current ? this.eventCard(engine.current) : this.introCard()));
      this.card.scrollTop = scroll;
      // shareable link to this moment (replaceState: don't flood the back button)
      const onStop = /^\/(?:(?:en|hi)\/)?stop\//.test(location.pathname);
      if (onStop && engine.current) {
        const te = txEvent(engine.current), loc = txLoc(this.content.locations.get(engine.current.location)!);
        document.title = `${te.title} (${loc.name}) — ${ui().appTitle}`;
      }
      if (!firstRender && !location.hash.startsWith('#@')) {
        if (onStop) {
          const base = import.meta.env.BASE_URL;
          const prefix = getLang() === 'hi' ? 'hi/' : '';
          const nextUrl = engine.current ? `${base}${prefix}stop/${engine.current.id}/${location.search}` : `${base}${getLang()}/${location.search}`;
          if (location.pathname + location.search !== nextUrl) history.replaceState(null, '', nextUrl);
        } else {
          const hash = engine.current ? `#event=${engine.current.id}` : '';
          if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search);
        }
      }
    }
    this.counter.textContent = `${i + 1} / ${n}`;
    this.timeline.render();
    this.renderFollow();
    if (!this.pathsMenu.hidden) this.renderPaths();
    this.btn.first.disabled = this.btn.prev.disabled = i < 0;
    this.btn.next.disabled = engine.isLast;
    this.btn.play.setAttribute('aria-label', engine.playing ? ui().pauseBtn : ui().playBtn);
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
    const u = ui();
    const items: HTMLElement[] = [item(null, u.everyone, null, "")];
    for (const c of content.characters.values()) {
      if (!c.token || !engine.hasAppeared(c.id)) continue;
      const km = engine.travelledKm(c.id, engine.index);
      items.push(item(c.id, txChar(c).name, c.color ?? null, km > 0 ? formatKm(km) : ''));
    }
    if (items.length === 1) items.push(el('div', 'none', u.pathsEmpty));
    this.pathsMenu.replaceChildren(...items);
  }

  private renderFollow(): void {
    const id = this.engine.focus;
    document.body.classList.toggle('following', !!id);
    this.followBox.hidden = !id;
    this.btn.paths.classList.toggle('on', !!id);
    if (!id) return;
    const c = txChar(this.content.characters.get(id)!);
    const km = this.engine.travelledKm(id, this.engine.index);
    const u = ui();
    this.followText.textContent = km > 0 ? fmt(u.followingKm, { name: c.name, km: formatKm(km) }) : fmt(u.following, { name: c.name });
    this.followBox.style.setProperty('--dot', c.color ?? '');
  }

  /** Tell the camera which part of the screen the card covers. */
  private updateInsets(): void {
    const mobile = window.matchMedia('(max-width: 760px)').matches;
    const compact = mobile || window.innerHeight <= 520;
    const topbar = document.getElementById('topbar')?.getBoundingClientRect();
    const follow = !this.followBox.hidden ? this.followBox.getBoundingClientRect() : null;
    const top = compact ? Math.round(Math.max(topbar?.bottom ?? 0, follow?.bottom ?? 0) + 6) : 0;
    if (document.body.classList.contains('card-hidden')) {
      const c = this.controls.getBoundingClientRect();
      this.camera.insets = { top, right: 0, bottom: mobile ? Math.max(0, window.innerHeight - c.top) : 0 };
      return;
    }
    const r = this.card.getBoundingClientRect();
    this.camera.insets = mobile
      ? { top, right: 0, bottom: Math.max(0, window.innerHeight - r.top) }
      : { top, right: Math.max(0, window.innerWidth - r.left + 8), bottom: 0 };
  }

  private sheetBar(title: string): HTMLButtonElement {
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'sheet-bar';
    const syncLabel = () => {
      const peek = document.body.classList.contains('card-peek');
      bar.setAttribute('aria-label', peek ? ui().sheetExpand : ui().sheetCollapse);
    };
    const grip = el('span', 'sheet-grip');
    grip.setAttribute('aria-hidden', 'true');
    const lbl = el('span', 'sheet-label', title);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'sheet-chev');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M3.5 6 8 10.5 12.5 6l-1-1L8 8.5 4.5 5z');
    svg.append(path);
    bar.append(grip, lbl, svg);
    syncLabel();

    let startY = 0;
    let swiped = false;
    bar.addEventListener('pointerdown', e => {
      startY = e.clientY;
      swiped = false;
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener('pointermove', e => {
      if (!bar.hasPointerCapture(e.pointerId) || swiped) return;
      const dy = e.clientY - startY;
      if (dy < -24) {
        swiped = true;
        if (document.body.classList.contains('card-peek')) document.body.classList.remove('card-peek');
        else document.body.classList.add('card-expanded');
        syncLabel(); this.updateInsets(); this.engine.reframe();
      } else if (dy > 24) {
        swiped = true;
        if (document.body.classList.contains('card-expanded')) document.body.classList.remove('card-expanded');
        else document.body.classList.add('card-peek');
        syncLabel(); this.updateInsets(); this.engine.reframe();
      }
    });
    bar.onclick = () => {
      if (swiped) return;
      const peek = document.body.classList.contains('card-peek');
      if (peek) document.body.classList.remove('card-peek');
      else {
        document.body.classList.remove('card-expanded');
        document.body.classList.add('card-peek');
      }
      syncLabel(); this.updateInsets(); this.engine.reframe();
    };
    return bar;
  }

  private introCard(): HTMLElement[] {
    const u = ui();
    const begin = el('button', 'begin', u.beginBtn);
    begin.onclick = () => this.engine.play();
    const total = this.content.events.length;
    const stopsP = el('p', 'src');
    const stopsLink = el('a', '', u.allStopsBtn);
    stopsLink.href = `${import.meta.env.BASE_URL}${getLang() === 'hi' ? 'hi/' : ''}stops/`;
    stopsP.append(stopsLink);
    const shareUrl = `${publicOrigin()}${getLang() === 'hi' ? '/hi/' : '/'}`;
    return [
      this.sheetBar(u.appTitle),
      el('h2', '', u.appTitle),
      el('p', 'text', u.introText),
      begin,
      el('p', 'hint', fmt(u.introHint, { total })),
      el('p', 'src', u.introSource),
      stopsP,
      makeShareRow(shareUrl, `${u.docTitle} — ${u.landingTagline}`),
    ];
  }

  private eventCard(e: StoryEvent): HTMLElement[] {
    const { content } = this;
    const u = ui();
    const te = txEvent(e);
    const rk = content.kandas.find(k => k.id === e.kanda);
    const kanda = rk ? txKanda(rk) : null;
    const loc = txLoc(content.locations.get(e.location)!);
    const out: HTMLElement[] = [this.sheetBar(`${e.order}. ${te.title}`)];

    out.push(el('div', 'kanda', kanda ? `${kanda.name} · ${kanda.meaning}` : e.kanda));
    const onStop = /^\/(?:(?:en|hi)\/)?stop\//.test(location.pathname);
    out.push(el(onStop ? 'h1' : 'h2', '', te.title));

    const place = el('div', 'place');
    place.append(el('strong', '', loc.name), el('span', '', ` — ${loc.modern} `), el('span', `conf ${loc.confidence}`, u.confidence[loc.confidence]));
    out.push(place);

    // journeys, grouped by (from, to, mode), with approximate distance
    const groups = new Map<string, { names: string[]; km: number }>();
    for (const m of e.moves ?? []) {
      const k = `${m.from}|${m.to}|${m.mode}`;
      const g = groups.get(k) ?? { names: [], km: this.engine.moveKm(m) };
      const c = content.characters.get(m.char);
      g.names.push(c ? txChar(c).name : m.char);
      groups.set(k, g);
    }
    for (const [k, { names, km }] of groups) {
      const [from, , mode] = k.split('|');
      const fromLoc = content.locations.get(from);
      const fromName = fromLoc ? txLoc(fromLoc).name : from;
      const tpl = names.length === 1 ? u.journeySingle : u.journeyPlural;
      const line = el('div', 'journey', fmt(tpl, { names: names.join(', '), mode: u.modes[mode as keyof typeof u.modes], from: fromName }));
      line.append(el('span', 'km', formatKm(km)));
      out.push(line);
    }

    const photo = te.image ?? loc.image;
    if (photo) out.push(placeFigure(photo));
    out.push(el('p', 'text', te.text));
    const why = el('p', 'why');
    why.append(el('strong', '', u.whyMatters), document.createTextNode(te.significance));
    out.push(why);

    const chips = el('div', 'chips');
    for (const id of e.present) {
      const rc = content.characters.get(id);
      if (!rc) continue;
      const c = txChar(rc);
      const chip = el('span', 'chip', c.name);
      chip.title = c.role;
      if (c.color) chip.style.setProperty('--dot', c.color);
      else chip.classList.add('plain');
      chips.append(chip);
    }
    out.push(chips);

    if (loc.alt?.length) out.push(el('p', 'alt', fmt(u.otherTraditionsCard, { list: loc.alt.join('; ') })));
    if (onStop) out.push(el('p', 'alt', loc.note));
    out.push(el('p', 'src', fmt(u.sourcePrefix, { source: te.source })));
    if (onStop) {
      const p = el('p', 'src');
      const a = el('a', '', u.allStopsBtn);
      a.href = `${import.meta.env.BASE_URL}${getLang() === 'hi' ? 'hi/' : ''}stops/`;
      p.append(a);
      out.push(p);
    }
    const who = txChar(this.content.characters.get(this.engine.focus ?? 'rama')!);
    const whoKm = this.engine.travelledKm(who.id, this.engine.index);
    if (whoKm > 0) out.push(el('p', 'total', fmt(u.travelledTotal, { name: who.name, km: formatKm(whoKm) })));
    if (this.engine.isLast) out.push(el('p', 'hint', u.endingHint));
    const shareUrl = `${publicOrigin()}${getLang() === 'hi' ? '/hi' : ''}/stop/${e.id}/`;
    out.push(makeShareRow(shareUrl, `${te.title} (${loc.name}) — ${u.appTitle}`));
    return out;
  }
}
