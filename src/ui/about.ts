import type { Content } from '../story/content.ts';
import { getLang, onLangChange, txEvent, txLoc, ui, type Lang } from '../i18n/i18n.ts';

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
  let builtLang: Lang | null = null;

  const build = () => {
    const u = ui();
    const ab = u.about;
    const close = h('button', { class: 'close', type: 'button', 'aria-label': u.close }, '×');
    close.onclick = () => dlg.close();

    const credited = [
      ...[...content.locations.values()].filter(l => l.image).map(l => {
        const tl = txLoc(l);
        return { name: tl.name, im: tl.image! };
      }),
      ...content.events.filter(e => e.image).map(e => {
        const te = txEvent(e);
        return { name: te.title, im: te.image! };
      }),
    ];
    const photos = credited.map(({ name, im }) =>
      h('li', null, `${name}: ${im.credit}, `, a(im.license, im.licenseUrl), ', ', a(u.wikimediaCommons, im.sourceUrl), im.changes ? ` (${im.changes})` : ''));

    const legend = (cls: string, label: string, text: string) =>
      h('li', null, h('span', { class: 'legend' }, h('span', { class: `pin ${cls}` }), h('b', null, label)), ` — ${text}`);

    const inner = h('div', { class: 'inner' },
      h('p', null, ab.intro),

      h('h3', null, ab.howTitle),
      h('ul', null, ...ab.howItems.map(item => h('li', null, item))),

      h('h3', null, ab.sourcesTitle),
      h('p', null, ab.sourcesLead),
      h('p', { class: 'small' }, ab.sourcesCaveat),

      h('h3', null, ab.datingTitle),
      h('p', null, ab.datingBody),

      h('h3', null, ab.placesTitle),
      h('p', null, ab.placesLead),
      h('ul', null, ...ab.legend.map(l => legend(l.cls, l.label, l.text))),
      h('p', { class: 'small' }, ab.placesNote),

      h('h3', null, ab.mapTitle),
      h('ul', null, ...ab.mapItems.map(item => h('li', null, item))),

      h('h3', null, ab.artTitle),
      h('ul', null,
        h('li', null, ab.artChars),
        ...photos.map(li => { li.prepend(ab.artPhotoPrefix); return li; }),
        h('li', null, ab.artFont),
        h('li', null, ab.artRender),
      ),
      h('p', { class: 'small' },
        h('a', { href: `${import.meta.env.BASE_URL}${getLang() === 'hi' ? 'hi/' : ''}stops/` }, u.allStopsBtn),
        ' · ',
        ab.footer,
        a(getLang() === 'hi' ? 'सुधार का सुझाव दें' : 'suggest a correction', 'https://github.com/varunsingh001/ramayana-atlas/issues'),
        '.',
      ),
    );

    const head = h('div', { class: 'head' }, h('h2', { id: 'about-title' }, u.aboutTitle), close);
    dlg.replaceChildren(head, inner);
    builtLang = getLang();
  };

  onLangChange(() => { if (dlg.open) build(); });

  btn.addEventListener('click', () => {
    if (builtLang !== getLang()) build();
    dlg.showModal();
    dlg.scrollTop = 0;
  });
  // click on the backdrop closes
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
}
