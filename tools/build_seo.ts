/**
 * Post-build SEO static generator (runs automatically after `vite build`).
 * Emits into dist/:
 *   - en/index.html & hi/index.html   (language-specific entry URLs with hreflang & canonicals)
 *   - stops/index.html & hi/stops/index.html (directory of all 74 stops by Kanda)
 *   - stop/<id>/index.html & hi/stop/<id>/index.html (74 EN + 74 HI live map stop pages + ram-setu alias)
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

function getStopData(e: StoryEvent, lang: 'en' | 'hi') {
  const u = lang === 'hi' ? hi.ui : EN_UI;
  const te = lang === 'hi' ? { ...e, ...hi.events[e.id] } : { ...e };
  const rawLoc = locs.get(e.location)!;
  const tloc = lang === 'hi' ? { ...rawLoc, ...hi.locations[rawLoc.id] } : { ...rawLoc };
  const rk = kandaMap.get(e.kanda)!;
  const tk = lang === 'hi' ? hi.kandas[rk.id] : rk;
  if (lang === 'hi' && e.image && hi.events[e.id]?.image) {
    te.image = { ...e.image, ...hi.events[e.id].image };
  }
  if (lang === 'hi' && rawLoc.image && hi.locations[rawLoc.id]?.image) {
    tloc.image = { ...rawLoc.image, ...hi.locations[rawLoc.id].image };
  }
  const photo = (te.image ?? tloc.image) as PlaceImage | undefined;
  return { u, te, tloc, rawLoc, tk, photo };
}

function patchAppShell(baseHtml: string, opts: {
  lang: 'en' | 'hi'; title: string; desc: string; canonical: string;
  enUrl: string; hiUrl: string; xDefaultUrl: string; ogImage: string;
  cardHtml: string; titleAsLink?: boolean; jsonLd?: unknown;
}): string {
  const u = opts.lang === 'hi' ? hi.ui : EN_UI;
  let out = baseHtml;
  out = out.replace(/<html lang="[^"]*">/, `<html lang="${opts.lang}">`);
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(opts.title)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${esc(opts.desc)}" />`);
  out = out.replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${opts.canonical}" />`);
  out = out.replace(/<link rel="alternate" hreflang="x-default" href="[^"]*"\s*\/>/, `<link rel="alternate" hreflang="x-default" href="${opts.xDefaultUrl}" />`);
  out = out.replace(/<link rel="alternate" hreflang="en" href="[^"]*"\s*\/>/, `<link rel="alternate" hreflang="en" href="${opts.enUrl}" />`);
  out = out.replace(/<link rel="alternate" hreflang="hi" href="[^"]*"\s*\/>/, `<link rel="alternate" hreflang="hi" href="${opts.hiUrl}" />`);
  out = out.replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${opts.canonical}" />`);
  out = out.replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${esc(opts.title)}" />`);
  out = out.replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${esc(opts.desc)}" />`);
  out = out.replace(/<meta property="og:image" content="[^"]*"\s*\/>/, `<meta property="og:image" content="${opts.ogImage}" />`);
  out = out.replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${esc(opts.title)}" />`);
  out = out.replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${esc(opts.desc)}" />`);
  out = out.replace(/<meta name="twitter:image" content="[^"]*"\s*\/>/, `<meta name="twitter:image" content="${opts.ogImage}" />`);
  if (opts.jsonLd) {
    out = out.replace('</head>', `  <script type="application/ld+json">${JSON.stringify(opts.jsonLd)}</script>\n</head>`);
  }
  const topTitleTag = opts.titleAsLink
    ? `<a id="title" href="/${opts.lang}/">${esc(u.appTitle)}</a>`
    : `<h1 id="title">${esc(u.appTitle)}</h1>`;
  out = out.replace(/<h1 id="title">[^<]*<\/h1>/, topTitleTag);
  out = out.replace(/<button id="btn-home"([^>]*)>([\s\S]*?)<span>[^<]*<\/span><\/button>/, `<button id="btn-home" type="button" aria-label="${esc(u.homeBtn)}" title="${esc(u.homeBtn)}">$2<span>${esc(u.homeBtn)}</span></button>`);
  out = out.replace(/<button id="btn-about"([^>]*)>[^<]*<\/button>/, `<button id="btn-about"$1>${esc(u.aboutBtn)}</button>`);
  out = out.replace(/<button id="btn-lang"([^>]*)>[^<]*<\/button>/, `<button id="btn-lang" type="button" aria-label="${esc(u.langSwitchLabel)}">${esc(u.langSwitchBtn)}</button>`);
  out = out.replace(/<div id="loading">[^<]*<\/div>/, `<div id="loading">${esc(u.loading)}</div>`);
  // landing hero (shown on entry pages; an inline script hides it on /stop/ and /stops/ pages)
  out = out.replace(/<p id="landing-stats">[^<]*<\/p>/, `<p id="landing-stats">${esc(u.landingStats)}</p>`);
  out = out.replace(/<h2 id="landing-title">[^<]*<\/h2>/, `<h2 id="landing-title">${esc(u.appTitle)}</h2>`);
  out = out.replace(/<p id="landing-tagline">[^<]*<\/p>/, `<p id="landing-tagline">${esc(u.landingTagline)}</p>`);
  out = out.replace(/<p id="landing-sub">[^<]*<\/p>/, `<p id="landing-sub">${esc(u.landingSub)}</p>`);
  out = out.replace(/<button id="landing-begin"([^>]*)>[^<]*<\/button>/, `<button id="landing-begin"$1>${esc(u.beginBtn)}</button>`);
  out = out.replace(/<button id="landing-explore"([^>]*)>[^<]*<\/button>/, `<button id="landing-explore"$1>${esc(u.exploreBtn)}</button>`);
  out = out.replace(/<a id="landing-stops" href="[^"]*">[^<]*<\/a>/, `<a id="landing-stops" href="/${opts.lang === 'hi' ? 'hi/' : ''}stops/">${esc(u.allStopsBtn)}</a>`);
  out = out.replace(/<button id="landing-lang"([^>]*)>[^<]*<\/button>/, `<button id="landing-lang"$1>${esc(u.langSwitchBtn)}</button>`);
  out = out.replace(/<aside id="card"[^>]*>[\s\S]*?<\/aside>/, `<aside id="card" aria-live="polite" aria-label="Story">\n${opts.cardHtml}\n  </aside>`);
  return out;
}

function localizeEntryHtml(baseHtml: string, lang: 'en' | 'hi'): string {
  const u = lang === 'hi' ? hi.ui : EN_UI;
  const desc = lang === 'hi'
    ? 'सरयू तट की अयोध्या से दण्डकारण्य और सागर पार लंका तक — वाल्मीकि रामायण के सभी 74 पड़ावों की संवादात्मक मानचित्र यात्रा व हिंदी-अंग्रेज़ी वाचन।'
    : 'Follow all 74 stops of the Valmiki Ramayana across an interactive hex map of India and Sri Lanka, with narration in English and Hindi.';
  const cardHtml = [
    `    <h2>${esc(u.appTitle)}</h2>`,
    `    <p class="text">${esc(u.introText)}</p>`,
    `    <p class="src">${esc(u.introSource)} · <a href="/${lang === 'hi' ? 'hi/' : ''}stops/">${esc(u.allStopsBtn)}</a> · <a href="${lang === 'hi' ? '/en/' : '/hi/'}">${esc(u.langSwitchBtn)}</a></p>`,
  ].join('\n');

  return patchAppShell(baseHtml, {
    lang,
    title: u.docTitle,
    desc,
    canonical: `${ORIGIN}/${lang}/`,
    enUrl: `${ORIGIN}/en/`,
    hiUrl: `${ORIGIN}/hi/`,
    xDefaultUrl: `${ORIGIN}/`,
    ogImage: `${ORIGIN}/${lang === 'hi' ? 'og-hi.jpg' : 'og.jpg'}`,
    cardHtml,
  });
}

/**
 * Generates a live map page focused on a specific stop URL (/stop/<id>/ or /hi/stop/<id>/),
 * with pre-rendered semantic HTML inside #card so both users (live map) and search engines
 * (full paragraph text, place context, JSON-LD, links) get the complete experience.
 */
function renderStopMapPage(baseHtml: string, e: StoryEvent, idx: number, lang: 'en' | 'hi'): string {
  const { u, te, tloc, rawLoc, tk, photo } = getStopData(e, lang);
  const enPath = `/stop/${e.id}/`;
  const hiPath = `/hi/stop/${e.id}/`;
  const canonical = `${ORIGIN}${lang === 'hi' ? hiPath : enPath}`;
  const title = lang === 'hi'
    ? `${te.title} (${tloc.name}) — रामायण यात्रा`
    : `${tloc.name} in the Ramayana: ${te.title} — Ramayana Yatra`;
  const desc = clip(`${tloc.name} (${tloc.modern}): ${te.text} ${te.significance}`);
  const ogImg = photo ? `${ORIGIN}/${photo.src}` : `${ORIGIN}/${lang === 'hi' ? 'og-hi.jpg' : 'og.jpg'}`;

  const prev = idx > 0 ? events[idx - 1] : null;
  const next = idx < events.length - 1 ? events[idx + 1] : null;
  const samePlace = events.filter(x => x.location === e.location && x.id !== e.id);
  const prefix = lang === 'hi' ? '/hi' : '';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: u.appTitle, item: `${ORIGIN}/${lang}/` },
          { '@type': 'ListItem', position: 2, name: u.allStopsBtn, item: `${ORIGIN}${prefix}/stops/` },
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

  const charChips = e.present.map(id => {
    const rc = chars.get(id);
    if (!rc) return '';
    const tc = lang === 'hi' ? { ...rc, ...hi.characters[id] } : rc;
    return `<span class="chip${rc.color ? '' : ' plain'}"${rc.color ? ` style="--dot:${rc.color}"` : ''}>${esc(tc.name)}</span>`;
  }).filter(Boolean).join('');

  const figHtml = photo
    ? `<figure class="place-img"><img src="/${esc(photo.src)}" alt="${esc(photo.alt)}" width="${photo.width}" height="${photo.height}" /><figcaption>${esc(photo.caption)}<span class="credit">${esc(photo.credit)} · <a href="${esc(photo.licenseUrl)}" rel="noopener noreferrer">${esc(photo.license)}</a> · <a href="${esc(photo.sourceUrl)}" rel="noopener noreferrer">${esc(u.wikimediaCommons)}</a></span></figcaption></figure>`
    : '';

  const relatedLinks = [
    prev ? `<a href="${prefix}/stop/${prev.id}/">← ${esc((lang === 'hi' ? hi.events[prev.id] : prev).title)}</a>` : '',
    next ? `<a href="${prefix}/stop/${next.id}/">${esc((lang === 'hi' ? hi.events[next.id] : next).title)} →</a>` : '',
    `<a href="${prefix}/stops/">${esc(u.allStopsBtn)}</a>`,
    `<a href="${lang === 'hi' ? enPath : hiPath}">${esc(u.langSwitchBtn)}</a>`,
  ].filter(Boolean).join(' · ');

  const moreHere = samePlace.length
    ? `<p class="src">${esc(tloc.name)}: ${samePlace.map(x => `<a href="${prefix}/stop/${x.id}/">${esc((lang === 'hi' ? hi.events[x.id] : x).title)}</a>`).join(' · ')}</p>`
    : '';

  const cardHtml = [
    `    <div class="kanda">${esc(tk.name)} · ${esc(tk.meaning)}</div>`,
    `    <h1>${esc(te.title)}</h1>`,
    `    <div class="place"><strong>${esc(tloc.name)}</strong> — ${esc(tloc.modern)} <span class="conf ${rawLoc.confidence}">${esc(u.confidence[rawLoc.confidence])}</span></div>`,
    figHtml ? `    ${figHtml}` : '',
    `    <p class="text">${esc(te.text)}</p>`,
    `    <p class="why"><strong>${esc(u.whyMatters)}</strong>${esc(te.significance)}</p>`,
    `    <p class="alt">${esc(tloc.note)}</p>`,
    charChips ? `    <div class="chips">${charChips}</div>` : '',
    tloc.alt?.length ? `    <p class="alt">${esc(fmt(u.otherTraditionsCard, { list: tloc.alt.join('; ') }))}</p>` : '',
    `    <p class="src">${esc(fmt(u.sourcePrefix, { source: te.source }))}</p>`,
    moreHere ? `    ${moreHere}` : '',
    `    <p class="src">${relatedLinks}</p>`,
  ].filter(Boolean).join('\n');

  return patchAppShell(baseHtml, {
    lang,
    title,
    desc,
    canonical,
    enUrl: `${ORIGIN}${enPath}`,
    hiUrl: `${ORIGIN}${hiPath}`,
    xDefaultUrl: `${ORIGIN}${enPath}`,
    ogImage: ogImg,
    cardHtml,
    titleAsLink: true,
    jsonLd,
  });
}

const INDEX_STYLE = `
  :root { --parchment: #f6ecd6; --ink: #2a1d0e; --muted: #6b5a40; --rule: #d9c39a; --accent: #b5541b; --bg: #0d2a45; --font: "Inter Variable", Inter, "Noto Sans Devanagari", "Kohinoor Devanagari", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font); line-height: 1.62; -webkit-font-smoothing: antialiased; }
  header { max-width: 780px; margin: 0 auto; padding: 18px 16px 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: #f3ead7; }
  header a { color: #ffd28a; text-decoration: none; font-weight: 600; font-size: 14px; }
  header .brand { font-size: 18px; font-weight: 700; color: #fff8e6; margin-right: auto; }
  header .pill { padding: 5px 12px; border: 1px solid rgba(243,234,215,.3); border-radius: 16px; background: rgba(20,32,48,.85); color: #f3ead7; font-size: 12.5px; }
  main { max-width: 780px; margin: 0 auto 48px; padding: 0 16px; }
  .card { background: var(--parchment); border: 1px solid var(--rule); border-radius: 14px; padding: 24px 26px; box-shadow: 0 14px 40px rgba(0,0,0,.45); }
  .kanda { font-size: 12px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: var(--accent); }
  html[lang="hi"] .kanda { letter-spacing: normal; }
  h1 { margin: 6px 0 8px; font-size: clamp(24px, 4vw, 32px); line-height: 1.2; letter-spacing: -0.015em; }
  h2 { margin: 22px 0 8px; font-size: 17px; color: var(--accent); }
  .cta { display: inline-block; margin: 10px 0 6px; padding: 11px 18px; border-radius: 9px; background: var(--accent); color: #fff; font-weight: 600; font-size: 15px; text-decoration: none; }
  .grid { list-style: none; padding: 0; margin: 10px 0 22px; display: grid; gap: 8px; }
  .grid a { display: flex; gap: 10px; align-items: baseline; padding: 10px 12px; background: #fff8e8; border: 1px solid var(--rule); border-radius: 9px; text-decoration: none; color: var(--ink); }
  .grid a:hover { border-color: var(--accent); }
  .grid .num { font-size: 12px; font-weight: 700; color: var(--accent); min-width: 24px; }
  .grid .loc { margin-left: auto; font-size: 12.5px; color: var(--muted); text-align: right; }
  .share-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 14px 0 8px; }
  .share-row .share-label { font-size: 12.5px; font-weight: 600; color: var(--muted); margin-right: 2px; }
  .share-row .share-btn { display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 999px; font: 600 12.5px var(--font); text-decoration: none; color: var(--ink); background: #fff8e8; border: 1px solid var(--rule); }
  .share-row .share-btn:hover { border-color: var(--accent); }
  .share-row .share-btn svg { width: 13px; height: 13px; fill: currentColor; }
  .share-row .share-whatsapp svg { color: #16803c; }
  .share-row .share-facebook svg { color: #1877f2; }
  @media (max-width: 600px) { .card { padding: 18px 16px; } .grid .loc { display: none; } }
`;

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
  const shareText = `${title} — ${u.appTitle}`;
  const shareBar = `<div class="share-row" aria-label="${esc(u.shareLabel)}"><span class="share-label">${esc(u.shareLabel)}</span><a class="share-btn share-whatsapp" href="https://wa.me/?text=${encodeURIComponent(`${shareText} ${canonical}`)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2a9.94 9.94 0 0 0-8.44 15.17L2.5 21.5l4.46-1.08A9.95 9.95 0 1 0 12.04 2Zm5.79 14.08c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.8-4.18-4.94-4.37-.14-.19-1.18-1.57-1.18-3s.75-2.12 1.01-2.41c.27-.29.58-.36.78-.36h.56c.18 0 .42-.07.66.5.24.58.83 2.02.9 2.17.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.75 1.24 1.61 2.01 1.1.98 2.04 1.29 2.33 1.43.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38Z"/></svg>WhatsApp</a><a class="share-btn share-facebook" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonical)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 21v-8.2h2.75l.41-3.2H13.5V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14c-.29-.04-1.3-.13-2.48-.13-2.45 0-4.13 1.5-4.13 4.25V9.6H7.4v3.2h2.78V21h3.32Z"/></svg>Facebook</a><a class="share-btn share-x" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(canonical)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z"/></svg>X</a></div>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <meta name="theme-color" content="#0d2a45" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" hreflang="x-default" href="${ORIGIN}/stops/" />
  <link rel="alternate" hreflang="en" href="${ORIGIN}/stops/" />
  <link rel="alternate" hreflang="hi" href="${ORIGIN}/hi/stops/" />
  <style>${INDEX_STYLE}</style>
</head>
<body>
  <header>
    <a class="brand" href="/${lang}/">${esc(u.appTitle)}</a>
    <a class="pill" href="/${lang}/">${esc(u.homeBtn)}</a>
    <a class="pill" href="${lang === 'hi' ? '/stops/' : '/hi/stops/'}">${esc(u.langSwitchBtn)}</a>
  </header>
  <main>
    <section class="card">
      <div class="kanda">${esc(u.appTitle)}</div>
      <h1>${esc(u.allStopsBtn)}</h1>
      <p>${esc(desc)}</p>
      <a class="cta" href="/${lang}/">${esc(mapCta)}</a>
      ${shareBar}
      ${sections}
    </section>
  </main>
</body>
</html>`;
}

function renderRamSetuAlias(baseHtml: string): string {
  const setuIdx = events.findIndex(e => e.id === 'setu');
  return renderStopMapPage(baseHtml, events[setuIdx], setuIdx, 'en')
    .replace(`<link rel="canonical" href="${ORIGIN}/stop/setu/" />`, `<link rel="canonical" href="${ORIGIN}/stop/setu/" />`);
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

// Dev server mode (vite.config.ts): print one stops directory page to stdout instead of building dist/.
const printIdx = process.argv.indexOf('--print-stops');
if (printIdx > 0) {
  process.stdout.write(renderStopsIndex(process.argv[printIdx + 1] === 'hi' ? 'hi' : 'en'));
  process.exit(0);
}

const baseHtml = readFileSync(resolve(DIST, 'index.html'), 'utf8');
writeOut('en/index.html', localizeEntryHtml(baseHtml, 'en'));
writeOut('hi/index.html', localizeEntryHtml(baseHtml, 'hi'));
writeOut('stops/index.html', renderStopsIndex('en'));
writeOut('hi/stops/index.html', renderStopsIndex('hi'));

events.forEach((e, i) => {
  writeOut(`stop/${e.id}/index.html`, renderStopMapPage(baseHtml, e, i, 'en'));
  writeOut(`hi/stop/${e.id}/index.html`, renderStopMapPage(baseHtml, e, i, 'hi'));
});
writeOut('stop/ram-setu/index.html', renderRamSetuAlias(baseHtml));
writeOut('sitemap.xml', buildSitemap());
writeOut('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);

console.log(`seo OK — generated /en/, /hi/, /stops/, ${events.length}×2 live map stop pages, sitemap.xml (${5 + events.length * 2} URLs)`);
