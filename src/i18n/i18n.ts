import type { GeoLabel } from '../map/mapData.ts';
import type { Terrain } from '../map/terrain.ts';
import type { Character, Confidence, Kanda, Location, MoveMode, PlaceImage, StoryEvent } from '../story/content.ts';

export type Lang = 'en' | 'hi';

export const EN_UI = {
  appTitle: 'Ramayana Yatra',
  docTitle: "Ramayana Yatra — Interactive Map of Rama's Journey",
  homeBtn: 'Home',
  aboutBtn: 'About',
  shareLabel: 'Share',
  shareWhatsApp: 'Share on WhatsApp',
  shareFacebook: 'Share on Facebook',
  shareX: 'Share on X',
  allStopsBtn: 'Browse all 74 stops',
  langSwitchBtn: 'हिन्दी',
  langSwitchLabel: 'Switch to Hindi',
  loading: 'Unrolling the map of Bharata…',
  hint: 'Scroll or pinch to zoom · Drag to pan · Click places & terrain to learn more',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  zoomFit: 'Show the whole map',
  controlsLabel: 'Story controls',
  timelineLabel: 'Story timeline',
  firstBtn: 'Back to start',
  prevBtn: 'Previous event',
  playBtn: 'Play',
  pauseBtn: 'Pause',
  nextBtn: 'Next event',
  audioOff: 'Listen to narration',
  audioOn: 'Mute narration',
  pathsBtn: 'Paths',
  pathsTitle: "Follow one character's journey",
  fogBtn: 'Fog',
  fogTitle: 'Fog of war: hide places the story has not reached yet',
  cardBtn: 'Card',
  cardShow: 'Show the story card',
  cardHide: 'Hide the story card',
  sheetExpand: 'Expand story',
  sheetCollapse: 'Minimize story',
  everyone: 'Everyone',
  pathsEmpty: 'Start the story to follow its characters.',
  following: 'Following {name}',
  followingKm: 'Following {name} · {km} so far',
  stopFollowing: 'Stop following',
  prologue: 'Prologue · the map of the epic',
  timelineStart: 'Start',
  timelineEvent: 'Event {i} of {n}: {title}',
  beginBtn: 'Begin the journey',
  landingTagline: 'Walk the epic, place by place.',
  landingSub: 'The Valmiki Ramayana on an interactive map of India and Lanka: 74 stops from Ayodhya to Lanka and home again, narrated in English and Hindi.',
  exploreBtn: 'Explore the map',
  landingStats: '74 stops · 35 real places · 6 Kandas · English & हिन्दी',
  landingImgAlt: 'Rama, Sita, Lakshmana and Hanuman stand on a rocky headland at sunrise, looking toward a line of stones crossing the sea to a distant golden city on an island.',
  introText: 'Follow Rama, Sita and Lakshmana across the map of Bharata: from Ayodhya on the Sarayu, through the forests of Dandaka, to Lanka across the sea. Each step of the story happens at a real place you can explore.',
  introHint: "{total} events across six Kandas. Use ← → to step, Space to play or pause, or drag along the timeline. Click any place or patch of land to learn about it; Paths follows one character's journey.",
  introSource: 'Places follow living tradition and are marked by confidence. The text gives an order of events, not calendar dates. Primary source: the Valmiki Ramayana.',
  whyMatters: 'Why it matters: ',
  otherTraditionsCard: 'Other traditions place this at: {list}.',
  otherTraditionsPopup: 'Other traditions: {list}.',
  sourcePrefix: 'Valmiki Ramayana · {source}',
  travelledTotal: '{name} has travelled {km} so far',
  endingHint: "Here the Yuddha Kanda ends. The Uttara Kanda (Sita in Valmiki's hermitage, Lava and Kusha) may be added later. Press ⏮ to journey again.",
  journeySingle: '{names} travels {mode} from {from} ',
  journeyPlural: '{names} travel {mode} from {from} ',
  kmApprox: '≈ {v} km',
  confidence: { 'widely-accepted': 'widely accepted', traditional: 'traditional site', speculative: 'speculative' } as Record<Confidence, string>,
  modes: { walk: 'on foot', chariot: 'by chariot', boat: 'by boat', flight: 'through the air', leap: 'in a single leap', bridge: 'across the Setu' } as Record<MoveMode, string>,
  inStory: 'In the story',
  notYetOnMap: 'This place appears in a part of the story not yet on the map.',
  close: 'Close',
  aboutTitle: 'About Ramayana Yatra',
  aboutTitleFull: 'About Ramayana Yatra',
  aboutPopupTitle: 'Details',
  elevation: 'Elevation ≈ {m} m above sea level',
  depth: 'Depth ≈ {m} m',
  nearRange: 'Near the {name} range',
  nearRegion: 'In or near {name}',
  onRiver: 'On the {name}',
  nearRiver: 'Near the {name}',
  nearestPlace: 'Nearest story place: {name} ({km})',
  outsideStoryLands: 'Beyond the lands of the story (shown greyed out)',
  wikimediaCommons: 'Wikimedia Commons',
  terrainName: {
    '0': 'Ocean', '1': 'Coast', '2': 'Plains', '3': 'Grassland', '4': 'Forest',
    '5': 'Hills', '6': 'Mountains', '7': 'Snow', '8': 'Desert',
  } as Record<string, string>,
  terrainAbout: {
    '0': 'Open ocean — the Sagara of the epic, which Hanuman leapt and the Setu crossed.',
    '1': 'Shallow coastal waters and shoals.',
    '2': 'Open plains and plateau land, dry for much of the year.',
    '3': 'Fertile river plains, the heartland of ancient kingdoms such as Kosala and Videha.',
    '4': 'Dense forest. Sages built their hermitages in forests like these, and the exile was spent in them.',
    '5': 'Hill country: old, worn ranges such as the Aravalli, Vindhya, Satpura and the Ghats.',
    '6': 'High mountains. The Himalaya (Himavat) is the abode of sages and gods in the epic.',
    '7': 'Snow-capped peaks of the high Himalaya.',
    '8': 'Arid desert: the Thar, called Maru in Sanskrit.',
  } as Record<string, string>,
  about: {
    intro: 'Ramayana Yatra retells the Ramayana as a journey across a map of India and Lanka. Every event happens at a place you can see, so the geography of the epic, its rivers, forests, mountains and the sea, becomes part of the story.',
    howTitle: 'How to use it',
    howItems: [
      'Press ▶ or use ← → to move through the story; Space plays and pauses. Drag along the timeline to jump to any moment.',
      'Drag to pan; scroll, pinch or use + / − to zoom.',
      'Click a place for its details and the events that happen there; click anywhere else to learn about the terrain.',
      "Paths highlights one character's whole journey (or tap a character on the map). Fog hides lands the story hasn't reached yet.",
      'Every moment has its own link (#event=…) you can share.',
    ],
    sourcesTitle: 'Sources',
    sourcesLead: 'The story follows the Valmiki Ramayana, the oldest complete version of the epic. All text here is an original summary written for this project, not a translation. Where popular retellings differ from Valmiki (for example the Lakshmana rekha, or Ahalya turned to stone), the cards say so.',
    sourcesCaveat: 'Sarga (chapter) numbers follow the common vulgate (Gita Press) numbering; other editions, such as the Baroda critical edition, number some chapters differently. Treat citations as a guide to where to read, not as exact references.',
    datingTitle: 'On dating',
    datingBody: 'The epic gives no calendar dates. The timeline shows the order of events, grouped by Kanda (book), not years. Some writers have proposed dates from astronomical details in the text; these proposals are disputed and are not used here.',
    placesTitle: 'Places and confidence',
    placesLead: 'Valmiki rarely gives locations that can be pinned on a modern map. Places follow living tradition, and each is marked by how widely its identification is accepted:',
    legend: [
      { cls: 'w', label: 'Widely accepted', text: 'a long, broadly shared identification (e.g. Ayodhya, Prayagraj, Chitrakoot).' },
      { cls: 't', label: 'Traditional site', text: 'a well-known pilgrimage or local tradition; other places may also claim it.' },
      { cls: 's', label: 'Speculative', text: 'the text gives few clues; the pin shows one reasonable guess.' },
    ],
    placesNote: 'Where several places claim the same event, the place popup lists the others. Journey distances are approximate: ground routes are measured along a plausible path, flights as the crow flies.',
    mapTitle: 'Map',
    mapItems: [
      'Coastlines, rivers and country borders: Natural Earth (public domain).',
      'Elevation and sea depth: NOAA ETOPO1 (public domain).',
      "India's boundary is shown as depicted by the Government of India, using Natural Earth's India point-of-view dataset. Neighbouring countries' borders are drawn from the same dataset.",
      "Forest, desert and grassland regions are simplified, hand-drawn approximations; ancient landscapes differed from today's.",
    ],
    artTitle: 'Art and credits',
    artChars: 'Character illustrations: original designs created for this project with an AI image model (Nano Banana Pro), based on traditional Ramayana iconography.',
    artPhotoPrefix: 'Photo — ',
    artFont: 'Typeface: Inter by Rasmus Andersson (SIL Open Font License).',
    artRender: 'Rendering: PixiJS (MIT).',
    footer: 'Made with respect for a story that is sacred to many. If you spot a mistake, or know a place better, ',
  },
};

export type UiStrings = typeof EN_UI;

interface ImageTranslation { alt: string; caption: string; changes?: string }
interface HiBundle {
  ui: UiStrings;
  kandas: Record<string, { name: string; meaning: string }>;
  rivers: Record<string, string>;
  labels: Record<string, { text: string; epic?: string }>;
  characters: Record<string, { name: string; role: string }>;
  locations: Record<string, { name: string; modern: string; note: string; alt?: string[]; image?: ImageTranslation }>;
  events: Record<string, { title: string; text: string; significance: string; source: string; image?: ImageTranslation }>;
}

const STORAGE_KEY = 'yatra-lang';
let currentLang: Lang = 'en';
let hiData: HiBundle | null = null;
const listeners: (() => void)[] = [];

export function getLang(): Lang { return currentLang; }
export function onLangChange(fn: () => void): void { listeners.push(fn); }

export async function initLang(): Promise<void> {
  const param = new URLSearchParams(location.search).get('lang');
  const p = location.pathname;
  const pathLang: Lang | null = /^\/hi(\/|$)/.test(p) ? 'hi' : /^\/(?:en|stops)(\/|$)|^\/stop\//.test(p) ? 'en' : null;
  const saved = (() => { try { return localStorage.getItem(STORAGE_KEY); } catch { return null; } })();
  const wanted: Lang = param === 'hi' || param === 'en' ? param : pathLang ?? (saved === 'hi' ? 'hi' : 'en');
  await setLang(wanted, false);
}

export async function setLang(lang: Lang, notify = true): Promise<void> {
  if (lang === 'hi' && !hiData) {
    const res = await fetch(`${import.meta.env.BASE_URL}data/hi.json?v=5`);
    if (!res.ok) throw new Error(`hi.json: HTTP ${res.status}`);
    hiData = await res.json();
  }
  currentLang = lang;
  document.documentElement.lang = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* private mode */ }
  if (notify) {
    const base = import.meta.env.BASE_URL;
    const p = location.pathname;
    let nextPath: string | null = null;
    if (p === base || /^\/(en|hi)\/?$/.test(p)) nextPath = `${base}${lang}/`;
    else if (/^\/(?:hi\/)?stop\/([\w-]+)\/?$/.test(p)) {
      const slug = /^\/(?:hi\/)?stop\/([\w-]+)\/?$/.exec(p)![1];
      nextPath = `${base}${lang === 'hi' ? 'hi/' : ''}stop/${slug}/`;
    }
    if (nextPath) history.replaceState(null, '', `${nextPath}${location.search}${location.hash}`);
    for (const fn of listeners) fn();
  }
}

export function ui(): UiStrings {
  return currentLang === 'hi' && hiData ? hiData.ui : EN_UI;
}

export function fmt(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export function txKanda(k: Kanda): Kanda {
  const tr = currentLang === 'hi' ? hiData?.kandas[k.id] : undefined;
  return tr ? { ...k, ...tr } : k;
}

export function txLoc(l: Location): Location {
  const tr = currentLang === 'hi' ? hiData?.locations[l.id] : undefined;
  if (!tr) return l;
  return {
    ...l,
    name: tr.name, modern: tr.modern, note: tr.note, alt: tr.alt ?? l.alt,
    image: l.image && tr.image ? mergeImage(l.image, tr.image) : l.image,
  };
}

export function txChar(c: Character): Character {
  const tr = currentLang === 'hi' ? hiData?.characters[c.id] : undefined;
  return tr ? { ...c, ...tr } : c;
}

export function txEvent(e: StoryEvent): StoryEvent {
  const tr = currentLang === 'hi' ? hiData?.events[e.id] : undefined;
  if (!tr) return e;
  return {
    ...e,
    title: tr.title, text: tr.text, significance: tr.significance, source: tr.source,
    image: e.image && tr.image ? mergeImage(e.image, tr.image) : e.image,
  };
}

export function txRiver(name: string): string {
  return (currentLang === 'hi' && hiData?.rivers[name]) || name;
}

export function txGeoLabel(l: GeoLabel): { text: string; epic?: string } {
  const tr = currentLang === 'hi' ? hiData?.labels[l.text] : undefined;
  return tr ?? { text: l.text, epic: l.epic };
}

export function txTerrain(t: Terrain): { name: string; about: string } {
  const u = ui();
  return { name: u.terrainName[String(t)], about: u.terrainAbout[String(t)] };
}

function mergeImage(im: PlaceImage, tr: ImageTranslation): PlaceImage {
  return { ...im, alt: tr.alt, caption: tr.caption, changes: tr.changes ?? im.changes };
}
