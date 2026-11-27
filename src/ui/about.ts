import type { Content } from '../story/content.ts';

type Node_ = string | HTMLElement;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> | null, ...kids: Node_[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
}
const a = (text: string, href: string) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

/** The "About" dialog: how to use it, sources, dating, place confidence, map data and credits. */
export function setupAbout(content: Content): void {
  const dlg = document.getElementById('about') as HTMLDialogElement;
  const btn = document.getElementById('btn-about')!;
  let built = false;

  const build = () => {
    const close = h('button', { class: 'close', type: 'button', 'aria-label': 'Close' }, '×');
    close.onclick = () => dlg.close();

    const credited = [
      ...[...content.locations.values()].filter(l => l.image).map(l => ({ name: l.name, im: l.image! })),
      ...content.events.filter(e => e.image).map(e => ({ name: e.title, im: e.image! })),
    ];
    const photos = credited.map(({ name, im }) =>
      h('li', null, `${name}: ${im.credit}, `, a(im.license, im.licenseUrl), ', via ', a('Wikimedia Commons', im.sourceUrl), im.changes ? ` (${im.changes})` : ''));

    const legend = (cls: string, label: string, text: string) =>
      h('li', null, h('span', { class: 'legend' }, h('span', { class: `pin ${cls}` }), h('b', null, label)), ` — ${text}`);

    const inner = h('div', { class: 'inner' },
      h('p', null, 'Ramayana Yatra retells the Ramayana as a journey across a map of India and Lanka. Every event happens at a place you can see, so the geography of the epic, its rivers, forests, mountains and the sea, becomes part of the story.'),

      h('h3', null, 'How to use it'),
      h('ul', null,
        h('li', null, 'Press ▶ or use ← → to move through the story; Space plays and pauses. Drag along the timeline to jump to any moment.'),
        h('li', null, 'Drag to pan; scroll, pinch or use + / − to zoom.'),
        h('li', null, 'Click a place for its details and the events that happen there; click anywhere else to learn about the terrain.'),
        h('li', null, 'Paths highlights one character\'s whole journey (or tap a character on the map). Fog hides lands the story hasn\'t reached yet.'),
        h('li', null, 'Every moment has its own link (#event=…) you can share.'),
      ),

      h('h3', null, 'Sources'),
      h('p', null, 'The story follows the ', h('b', null, 'Valmiki Ramayana'), ', the oldest complete version of the epic. All text here is an original summary written for this project, not a translation. Where popular retellings differ from Valmiki (for example the Lakshmana rekha, or Ahalya turned to stone), the cards say so.'),
      h('p', { class: 'small' }, 'Sarga (chapter) numbers follow the common vulgate (Gita Press) numbering; other editions, such as the Baroda critical edition, number some chapters differently. Treat citations as a guide to where to read, not as exact references.'),

      h('h3', null, 'On dating'),
      h('p', null, 'The epic gives no calendar dates. The timeline shows the ', h('b', null, 'order'), ' of events, grouped by Kanda (book), not years. Some writers have proposed dates from astronomical details in the text; these proposals are disputed and are not used here.'),

      h('h3', null, 'Places and confidence'),
      h('p', null, 'Valmiki rarely gives locations that can be pinned on a modern map. Places follow living tradition, and each is marked by how widely its identification is accepted:'),
      h('ul', null,
        legend('w', 'Widely accepted', 'a long, broadly shared identification (e.g. Ayodhya, Prayagraj, Chitrakoot).'),
        legend('t', 'Traditional site', 'a well-known pilgrimage or local tradition; other places may also claim it.'),
        legend('s', 'Speculative', 'the text gives few clues; the pin shows one reasonable guess.'),
      ),
      h('p', { class: 'small' }, 'Where several places claim the same event, the place popup lists the others. Journey distances are approximate: ground routes are measured along a plausible path, flights as the crow flies.'),

      h('h3', null, 'Map'),
      h('ul', null,
        h('li', null, 'Coastlines, rivers and country borders: ', a('Natural Earth', 'https://www.naturalearthdata.com/'), ' (public domain).'),
        h('li', null, 'Elevation and sea depth: ', a('NOAA ETOPO1', 'https://www.ncei.noaa.gov/products/etopo-global-relief-model'), ' (public domain).'),
        h('li', null, h('b', null, 'India\'s boundary is shown as depicted by the Government of India'), ', using Natural Earth\'s India point-of-view dataset. Neighbouring countries\' borders are drawn from the same dataset.'),
        h('li', null, 'Forest, desert and grassland regions are simplified, hand-drawn approximations; ancient landscapes differed from today\'s.'),
      ),

      h('h3', null, 'Art and credits'),
      h('ul', null,
        h('li', null, 'Character illustrations: original designs created for this project with an AI image model (Nano Banana Pro), based on traditional Ramayana iconography.'),
        ...photos.map(li => { li.prepend('Photo — '); return li; }),
        h('li', null, 'Typeface: Inter by Rasmus Andersson (', a('SIL Open Font License', 'https://openfontlicense.org/'), ').'),
        h('li', null, 'Rendering: ', a('PixiJS', 'https://pixijs.com/'), ' (MIT).'),
      ),
      h('p', { class: 'small' }, 'Made with respect for a story that is sacred to many. If you spot a mistake, or know a place better, ', a('suggest a correction', 'https://github.com/varunsingh001/ramayana-atlas/issues'), '.'),
    );

    const head = h('div', { class: 'head' }, h('h2', { id: 'about-title' }, 'About Ramayana Yatra'), close);
    dlg.replaceChildren(head, inner);
    built = true;
  };

  btn.addEventListener('click', () => {
    if (!built) build();
    dlg.showModal();
    dlg.scrollTop = 0;
  });
  // click on the backdrop closes
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
}
