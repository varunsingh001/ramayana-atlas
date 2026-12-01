/**
 * Post-build SEO static generator (runs automatically after `vite build`).
 * Emits into dist/:
 *   - en/index.html & hi/index.html   (language-specific entry URLs with hreflang & canonicals)
 *   - stops/index.html & hi/stops/index.html (directory of all 74 stops by Kanda)
 *   - stop/<id>/index.html & hi/stop/<id>/index.html (74 EN + 74 HI static stop pages + ram-setu alias)
 *   - sitemap.xml & robots.txt
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EN_UI, fmt } from '../src/i18n/i18n.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(ROOT, 'dist');
const DATA = resolve(ROOT, 'public/data');
const ORIGIN = 'https://ramayanayatra.fyi';

interface PlaceImage {
  src: string; width: number; height: number; alt: string; caption: string;
  credit: string; license: string; licenseUrl: string; sourceUrl: string; changes?: string;
}
interface Location {
  id: string; name: string; modern: string; lat: number; lon: number;
  confidence: 'widely-accepted' | 'traditional' | 'speculative';
  note: string; alt?: string[]; image?: PlaceImage;
}
interface Character { id: string; name: string; role: string; color?: string }
interface Kanda { id: string; name: string; meaning: string }
interface StoryEvent {
  id: string; order: number; kanda: string; location: string; title: string;
  present: string[]; text: string; significance: string; source: string;
  moves?: { char: string; from: string; to: string; mode: string }[];
  image?: PlaceImage;
}

const loadJson = (name: string) => JSON.parse(readFileSync(resolve(DATA, name), 'utf8'));
const { locations: rawLocs } = loadJson('locations.json') as { locations: Location[] };
const { characters: rawChars } = loadJson('characters.json') as { characters: Character[] };
const { kandas, events } = loadJson('events.json') as { kandas: Kanda[]; events: StoryEvent[] };
const hi = loadJson('hi.json');

const locs = new Map(rawLocs.map(l => [l.id, l]));
const chars = new Map(rawChars.map(c => [c.id, c]));
const kandaMap = new Map(kandas.map(k => [k.id, k]));

const esc = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const clip = (s: string, max = 158) => {
  const clean = s.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
};

function writeOut(relPath: string, content: string): void {
  const full = resolve(DIST, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

function localizeEntryHtml(baseHtml: string, lang: 'en' | 'hi'): string {
  const u = lang === 'hi' ? hi.ui : EN_UI;
  const url = `${ORIGIN}/${lang}/`;
  const desc = lang === 'hi'
    ? 'सरयू तट की अयोध्या से दण्डकारण्य और सागर पार लंका तक — वाल्मीकि रामायण के सभी 74 पड़ावों की संवादात्मक मानचित्र यात्रा व हिंदी-अंग्रेज़ी वाचन।'
    : 'Follow all 74 stops of the Valmiki Ramayana across an interactive hex map of India and Sri Lanka, with narration in English and Hindi.';
  const introCardHtml = [
    `    <h2>${esc(u.appTitle)}</h2>`,
    `    <p class="text">${esc(u.introText)}</p>`,
    `    <p class="src">${esc(u.introSource)} · <a href="/${lang === 'hi' ? 'hi/' : ''}stops/">${esc(u.allStopsBtn)}</a> · <a href="${lang === 'hi' ? '/en/' : '/hi/'}">${esc(u.langSwitchBtn)}</a></p>`,
  ].join('\n');

  let out = baseHtml;
  out = out.replace(/<html lang="[^"]*">/, `<html lang="${lang}">`);
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(u.docTitle)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${esc(desc)}" />`);
  out = out.replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${url}" />`);
  out = out.replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${url}" />`);
  out = out.replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${esc(u.docTitle)}" />`);
  out = out.replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${esc(desc)}" />`);
  out = out.replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${esc(u.docTitle)}" />`);
  out = out.replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${esc(desc)}" />`);
  out = out.replace(/<h1 id="title">[^<]*<\/h1>/, `<h1 id="title">${esc(u.appTitle)}</h1>`);
  out = out.replace(/<button id="btn-about"([^>]*)>[^<]*<\/button>/, `<button id="btn-about"$1>${esc(u.aboutBtn)}</button>`);
  out = out.replace(/<button id="btn-lang"([^>]*)>[^<]*<\/button>/, `<button id="btn-lang" type="button" aria-label="${esc(u.langSwitchLabel)}">${esc(u.langSwitchBtn)}</button>`);
  out = out.replace(/<aside id="card"[^>]*>[\s\S]*?<\/aside>/, `<aside id="card" aria-live="polite" aria-label="Story">\n${introCardHtml}\n  </aside>`);
  return out;
}

const PAGE_STYLE = `
  :root { --parchment: #f6ecd6; --ink: #2a1d0e; --muted: #6b5a40; --rule: #d9c39a; --accent: #b5541b; --bg: #0d2a45; --font: "Inter Variable", Inter, "Noto Sans Devanagari", "Kohinoor Devanagari", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font); line-height: 1.62; -webkit-font-smoothing: antialiased; }
  header { max-width: 780px; margin: 0 auto; padding: 18px 16px 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: #f3ead7; }
  header a { color: #ffd28a; text-decoration: none; font-weight: 600; font-size: 14px; }
  header a:hover { text-decoration: underline; }
  header .brand { font-size: 18px; font-weight: 700; color: #fff8e6; margin-right: auto; }
  header .pill { padding: 5px 12px; border: 1px solid rgba(243,234,215,.3); border-radius: 16px; background: rgba(20,32,48,.85); color: #f3ead7; font-size: 12.5px; }
  main { max-width: 780px; margin: 0 auto 48px; padding: 0 16px; }
  .card { background: var(--parchment); border: 1px solid var(--rule); border-radius: 14px; padding: 24px 26px; box-shadow: 0 14px 40px rgba(0,0,0,.45); }
  .kanda { font-size: 12px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: var(--accent); }
  html[lang="hi"] .kanda { letter-spacing: normal; }
  h1 { margin: 6px 0 8px; font-size: clamp(24px, 4vw, 32px); line-height: 1.2; letter-spacing: -0.015em; }
  h2 { margin: 22px 0 8px; font-size: 17px; color: var(--accent); }
  .place { font-size: 15px; color: var(--muted); padding-bottom: 12px; border-bottom: 1px solid var(--rule); }
  .place strong { color: var(--ink); }
  .conf { display: inline-block; font-size: 11.5px; padding: 1px 7px; border-radius: 9px; border: 1px solid currentColor; vertical-align: 1px; margin-left: 4px; }
  .conf.widely-accepted { color: #2b7a3d; }
  .conf.traditional { color: #8a5a00; }
  .conf.speculative { color: #8a4b6b; border-style: dashed; }
  .cta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 16px 0; }
  .cta { display: inline-block; padding: 11px 18px; border-radius: 9px; background: var(--accent); color: #fff; font-weight: 600; font-size: 15px; text-decoration: none; }
  .cta:hover { filter: brightness(1.08); }
  audio { height: 38px; max-width: 100%; }
  .lead { font-size: 16.5px; margin: 14px 0; }
  .why { margin: 14px 0; padding: 11px 14px; background: rgba(181,84,27,.08); border-left: 3px solid var(--accent); border-radius: 0 8px 8px 0; }
  figure { margin: 16px 0; }
  figure img { display: block; width: 100%; max-height: 360px; object-fit: cover; border-radius: 10px; border: 1px solid var(--rule); }
  figcaption { font-size: 12.5px; color: var(--muted); margin-top: 6px; }
  figcaption a { color: inherit; }
  .meta-note { font-size: 14px; color: var(--muted); }
  .chars { display: flex; flex-wrap: wrap; gap: 8px; padding: 0; list-style: none; margin: 8px 0; }
  .chars li { padding: 4px 10px; border-radius: 14px; background: #fff8e8; border: 1px solid var(--rule); font-size: 13px; }
  .links { padding-left: 18px; margin: 8px 0; }
  .links li { margin: 5px 0; }
  .links a, .nav-stops a { color: var(--accent); font-weight: 600; text-decoration: none; }
  .links a:hover, .nav-stops a:hover { text-decoration: underline; }
  .nav-stops { margin-top: 24px; padding-top: 14px; border-top: 1px solid var(--rule); display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 14px; }
  .grid { list-style: none; padding: 0; margin: 10px 0 22px; display: grid; gap: 8px; }
  .grid a { display: flex; gap: 10px; align-items: baseline; padding: 10px 12px; background: #fff8e8; border: 1px solid var(--rule); border-radius: 9px; text-decoration: none; color: var(--ink); }
  .grid a:hover { border-color: var(--accent); }
  .grid .num { font-size: 12px; font-weight: 700; color: var(--accent); min-width: 24px; }
  .grid .loc { margin-left: auto; font-size: 12.5px; color: var(--muted); text-align: right; }
  @media (max-width: 600px) { .card { padding: 18px 16px; } .grid .loc { display: none; } }
`;

function pageHead(opts: {
  lang: 'en' | 'hi'; title: string; desc: string; canonical: string;
  enUrl: string; hiUrl: string; xDefaultUrl: string; image: string; jsonLd?: unknown;
}): string {
  return `<!doctype html>
<html lang="${opts.lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(opts.title)}</title>
  <meta name="description" content="${esc(opts.desc)}" />
  <meta name="theme-color" content="#0d2a45" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="canonical" href="${opts.canonical}" />
  <link rel="alternate" hreflang="x-default" href="${opts.xDefaultUrl}" />
  <link rel="alternate" hreflang="en" href="${opts.enUrl}" />
  <link rel="alternate" hreflang="hi" href="${opts.hiUrl}" />
  <meta property="og:type" content="article" />
  <meta property="og:url" content="${opts.canonical}" />
  <meta property="og:title" content="${esc(opts.title)}" />
  <meta property="og:description" content="${esc(opts.desc)}" />
  <meta property="og:image" content="${opts.image}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(opts.title)}" />
  <meta name="twitter:description" content="${esc(opts.desc)}" />
  <meta name="twitter:image" content="${opts.image}" />
  ${opts.jsonLd ? `<script type="application/ld+json">${JSON.stringify(opts.jsonLd)}</script>` : ''}
  <style>${PAGE_STYLE}</style>
</head>`;
}

function getStopData(e: StoryEvent, lang: 'en' | 'hi') {
  const u = lang === 'hi' ? hi.ui : EN_UI;
  const te = lang === 'hi' ? { ...e, ...hi.events[e.id] } : e;
  const rawLoc = locs.get(e.location)!;
  const tloc = lang === 'hi' ? { ...rawLoc, ...hi.locations[rawLoc.id] } : rawLoc;
  const rk = kandaMap.get(e.kanda)!;
  const tk = lang === 'hi' ? hi.kandas[rk.id] : rk;
  if (lang === 'hi' && e.image && hi.events[e.id]?.image) {
    te.image = { ...e.image, ...hi.events[e.id].image };
  }
  if (lang === 'hi' && rawLoc.image && hi.locations[rawLoc.id]?.image) {
    tloc.image = { ...rawLoc.image, ...hi.locations[rawLoc.id].image };
  }
  const finalPhoto = te.image ?? tloc.image;
  return { u, te, tloc, rawLoc, tk, photo: finalPhoto };
}

function renderStopPage(e: StoryEvent, idx: number, lang: 'en' | 'hi'): string {
  const { u, te, tloc, rawLoc, tk, photo } = getStopData(e, lang);
  const enPath = `/stop/${e.id}/`;
  const hiPath = `/hi/stop/${e.id}/`;
  const canonical = `${ORIGIN}${lang === 'hi' ? hiPath : enPath}`;
  const title = lang === 'hi'
    ? `${te.title} (${tloc.name}) — रामायण यात्रा`
    : `${tloc.name} in the Ramayana: ${te.title} — Ramayana Yatra`;
  const desc = clip(`${tloc.name} (${tloc.modern}): ${te.text} ${te.significance}`);
  const ogImg = photo ? `${ORIGIN}/${photo.src}` : `${ORIGIN}/og.png`;

  const prev = idx > 0 ? events[idx - 1] : null;
  const next = idx < events.length - 1 ? events[idx + 1] : null;
  const samePlace = events.filter(x => x.location === e.location && x.id !== e.id);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: u.appTitle, item: `${ORIGIN}/${lang}/` },
          { '@type': 'ListItem', position: 2, name: u.allStopsBtn, item: `${ORIGIN}/${lang === 'hi' ? 'hi/' : ''}stops/` },
          { '@type': 'ListItem', position: 3, name: te.title, item: canonical },
        ],
      },
      {
        '@type': 'Article',
        headline: te.title,
        description: desc,
        inLanguage: lang,
        image: ogImg,
        mainEntityOfPage: canonical,
        about: {
          '@type': 'Place',
          name: tloc.name,
          description: tloc.note,
          geo: { '@type': 'GeoCoordinates', latitude: rawLoc.lat, longitude: rawLoc.lon },
        },
      },
    ],
  };

  const head = pageHead({
    lang, title, desc, canonical,
    enUrl: `${ORIGIN}${enPath}`,
    hiUrl: `${ORIGIN}${hiPath}`,
    xDefaultUrl: `${ORIGIN}${enPath}`,
    image: ogImg,
    jsonLd,
  });

  const prefix = lang === 'hi' ? '/hi' : '';
  const mapHref = `/${lang}/#event=${e.id}`;
  const otherLangHref = lang === 'hi' ? enPath : hiPath;
  const stopsHref = `${prefix}/stops/`;
  const ctaText = lang === 'hi' ? 'मानचित्र पर इस पड़ाव को देखें →' : 'Open this stop on the interactive map →';
  const stopCount = lang === 'hi' ? `पड़ाव ${e.order} / ${events.length}` : `Stop ${e.order} of ${events.length}`;
  const placeHeading = lang === 'hi' ? 'स्थान व परंपरा' : 'Place & geography';
  const charsHeading = lang === 'hi' ? 'इस प्रसंग के प्रमुख पात्र' : 'Characters in this episode';
  const moreHereHeading = lang === 'hi' ? `${tloc.name} से जुड़े अन्य प्रसंग` : `More episodes at ${tloc.name}`;
  const listenLabel = lang === 'hi' ? 'इस प्रसंग को सुनें' : 'Listen to narration';

  const charItems = e.present.map(id => {
    const rc = chars.get(id);
    if (!rc) return '';
    const tc = lang === 'hi' ? { ...rc, ...hi.characters[id] } : rc;
    return `<li><strong>${esc(tc.name)}</strong> — ${esc(tc.role)}</li>`;
  }).filter(Boolean).join('');

  const samePlaceHtml = samePlace.length ? `
    <h2>${esc(moreHereHeading)}</h2>
    <ul class="links">
      ${samePlace.map(x => {
        const tx = lang === 'hi' ? hi.events[x.id] : x;
        return `<li>${x.order}. <a href="${prefix}/stop/${x.id}/">${esc(tx.title)}</a></li>`;
      }).join('')}
    </ul>` : '';

  const prevHtml = prev
    ? `<a href="${prefix}/stop/${prev.id}/">← ${prev.order}. ${esc((lang === 'hi' ? hi.events[prev.id] : prev).title)}</a>`
    : '<span></span>';
  const nextHtml = next
    ? `<a href="${prefix}/stop/${next.id}/">${next.order}. ${esc((lang === 'hi' ? hi.events[next.id] : next).title)} →</a>`
    : '<span></span>';

  return `${head}
<body>
  <header>
    <a class="brand" href="/${lang}/">${esc(u.appTitle)}</a>
    <a class="pill" href="${stopsHref}">${esc(u.allStopsBtn)}</a>
    <a class="pill" href="${otherLangHref}">${esc(u.langSwitchBtn)}</a>
  </header>
  <main>
    <article class="card">
      <div class="kanda">${esc(tk.name)} · ${esc(tk.meaning)} · ${esc(stopCount)}</div>
      <h1>${esc(te.title)}</h1>
      <div class="place">
        <strong>${esc(tloc.name)}</strong> — ${esc(tloc.modern)}
        <span class="conf ${rawLoc.confidence}">${esc(u.confidence[rawLoc.confidence])}</span>
      </div>
      <div class="cta-row">
        <a class="cta" href="${mapHref}">${esc(ctaText)}</a>
        <audio controls preload="none" aria-label="${esc(listenLabel)}" src="/audio/${lang}/${e.id}.mp3"></audio>
      </div>
      ${photo ? `<figure><img src="/${esc(photo.src)}" alt="${esc(photo.alt)}" width="${photo.width}" height="${photo.height}" /><figcaption>${esc(photo.caption)} (${esc(photo.credit)}, <a href="${esc(photo.licenseUrl)}" rel="noopener noreferrer">${esc(photo.license)}</a>, <a href="${esc(photo.sourceUrl)}" rel="noopener noreferrer">${esc(u.wikimediaCommons)}</a>)</figcaption></figure>` : ''}
      <p class="lead">${esc(te.text)}</p>
      <p class="why"><strong>${esc(u.whyMatters)}</strong>${esc(te.significance)}</p>
      <h2>${esc(placeHeading)}</h2>
      <p>${esc(tloc.note)}</p>
      ${tloc.alt?.length ? `<p class="meta-note">${esc(fmt(u.otherTraditionsCard, { list: tloc.alt.join('; ') }))}</p>` : ''}
      ${charItems ? `<h2>${esc(charsHeading)}</h2><ul class="chars">${charItems}</ul>` : ''}
      <p class="meta-note">${esc(fmt(u.sourcePrefix, { source: te.source }))}</p>
      ${samePlaceHtml}
      <nav class="nav-stops" aria-label="Adjacent stops">${prevHtml}${nextHtml}</nav>
    </article>
  </main>
</body>
</html>`;
}

function renderStopsIndex(lang: 'en' | 'hi'): string {
  const u = lang === 'hi' ? hi.ui : EN_UI;
  const prefix = lang === 'hi' ? '/hi' : '';
  const canonical = `${ORIGIN}${prefix}/stops/`;
  const title = lang === 'hi'
    ? 'रामायण यात्रा के सभी 74 पड़ाव — संपूर्ण कथा क्रम'
    : 'All 74 Stops of Ramayana Yatra — Complete Journey Index';
  const desc = lang === 'hi'
    ? 'बालकाण्ड से लंकाकाण्ड और दीपावली तक वाल्मीकि रामायण के सभी 74 पड़ाव व मानचित्र लिंक।'
    : 'Explore every stop along Rama’s journey from Ayodhya to Lanka across all six Kandas of the Valmiki Ramayana.';

  const head = pageHead({
    lang, title, desc, canonical,
    enUrl: `${ORIGIN}/stops/`,
    hiUrl: `${ORIGIN}/hi/stops/`,
    xDefaultUrl: `${ORIGIN}/stops/`,
    image: `${ORIGIN}/og.png`,
  });

  const sections = kandas.map(rk => {
    const list = events.filter(e => e.kanda === rk.id);
    if (!list.length) return '';
    const tk = lang === 'hi' ? hi.kandas[rk.id] : rk;
    const rows = list.map(e => {
      const te = lang === 'hi' ? hi.events[e.id] : e;
      const rawLoc = locs.get(e.location)!;
      const tloc = lang === 'hi' ? hi.locations[rawLoc.id] : rawLoc;
      return `<li><a href="${prefix}/stop/${e.id}/"><span class="num">${e.order}</span><span>${esc(te.title)}</span><span class="loc">${esc(tloc.name)}</span></a></li>`;
    }).join('');
    return `<h2>${esc(tk.name)} · ${esc(tk.meaning)}</h2><ul class="grid">${rows}</ul>`;
  }).join('\n');

  const mapCta = lang === 'hi' ? 'संवादात्मक मानचित्र खोलें →' : 'Open the interactive map →';
  return `${head}
<body>
  <header>
    <a class="brand" href="/${lang}/">${esc(u.appTitle)}</a>
    <a class="pill" href="${lang === 'hi' ? '/stops/' : '/hi/stops/'}">${esc(u.langSwitchBtn)}</a>
  </header>
  <main>
    <section class="card">
      <div class="kanda">${esc(u.appTitle)}</div>
      <h1>${esc(u.allStopsBtn)}</h1>
      <p class="lead">${esc(desc)}</p>
      <div class="cta-row"><a class="cta" href="/${lang}/">${esc(mapCta)}</a></div>
      ${sections}
    </section>
  </main>
</body>
</html>`;
}

function renderRamSetuAlias(): string {
  const target = `${ORIGIN}/stop/setu/`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Ram Setu in the Ramayana — Ramayana Yatra</title>
  <link rel="canonical" href="${target}" />
  <meta http-equiv="refresh" content="0; url=/stop/setu/" />
</head>
<body>
  <p>Redirecting to <a href="/stop/setu/">Ram Setu — The Setu is built</a>…</p>
</body>
</html>`;
}

function buildSitemap(): string {
  const entries: { loc: string; alts?: { hreflang: string; href: string }[] }[] = [
    {
      loc: `${ORIGIN}/`,
      alts: [
        { hreflang: 'x-default', href: `${ORIGIN}/` },
        { hreflang: 'en', href: `${ORIGIN}/en/` },
        { hreflang: 'hi', href: `${ORIGIN}/hi/` },
      ],
    },
    {
      loc: `${ORIGIN}/en/`,
      alts: [
        { hreflang: 'x-default', href: `${ORIGIN}/` },
        { hreflang: 'en', href: `${ORIGIN}/en/` },
        { hreflang: 'hi', href: `${ORIGIN}/hi/` },
      ],
    },
    {
      loc: `${ORIGIN}/hi/`,
      alts: [
        { hreflang: 'x-default', href: `${ORIGIN}/` },
        { hreflang: 'en', href: `${ORIGIN}/en/` },
        { hreflang: 'hi', href: `${ORIGIN}/hi/` },
      ],
    },
    {
      loc: `${ORIGIN}/stops/`,
      alts: [
        { hreflang: 'x-default', href: `${ORIGIN}/stops/` },
        { hreflang: 'en', href: `${ORIGIN}/stops/` },
        { hreflang: 'hi', href: `${ORIGIN}/hi/stops/` },
      ],
    },
    {
      loc: `${ORIGIN}/hi/stops/`,
      alts: [
        { hreflang: 'x-default', href: `${ORIGIN}/stops/` },
        { hreflang: 'en', href: `${ORIGIN}/stops/` },
        { hreflang: 'hi', href: `${ORIGIN}/hi/stops/` },
      ],
    },
  ];

  for (const e of events) {
    const alts = [
      { hreflang: 'x-default', href: `${ORIGIN}/stop/${e.id}/` },
      { hreflang: 'en', href: `${ORIGIN}/stop/${e.id}/` },
      { hreflang: 'hi', href: `${ORIGIN}/hi/stop/${e.id}/` },
    ];
    entries.push({ loc: `${ORIGIN}/stop/${e.id}/`, alts });
    entries.push({ loc: `${ORIGIN}/hi/stop/${e.id}/`, alts });
  }

  const urls = entries.map(u => {
    const links = (u.alts ?? []).map(a => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}" />`).join('\n');
    return `  <url>\n    <loc>${u.loc}</loc>\n${links}\n  </url>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

const baseHtml = readFileSync(resolve(DIST, 'index.html'), 'utf8');
writeOut('en/index.html', localizeEntryHtml(baseHtml, 'en'));
writeOut('hi/index.html', localizeEntryHtml(baseHtml, 'hi'));
writeOut('stops/index.html', renderStopsIndex('en'));
writeOut('hi/stops/index.html', renderStopsIndex('hi'));

events.forEach((e, i) => {
  writeOut(`stop/${e.id}/index.html`, renderStopPage(e, i, 'en'));
  writeOut(`hi/stop/${e.id}/index.html`, renderStopPage(e, i, 'hi'));
});
writeOut('stop/ram-setu/index.html', renderRamSetuAlias());
writeOut('sitemap.xml', buildSitemap());
writeOut('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);

console.log(`seo OK — generated /en/, /hi/, /stops/, ${events.length}×2 stop pages, sitemap.xml (${5 + events.length * 2} URLs)`);
