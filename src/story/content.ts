// Story content types + loader. Schema is enforced by tools/validate_content.ts.

import type { FxTheme } from '../fx/moments.ts';

export type Confidence = 'widely-accepted' | 'traditional' | 'speculative';
export type MoveMode = 'walk' | 'chariot' | 'boat' | 'flight' | 'leap' | 'bridge';

export interface Location {
  id: string; name: string; modern: string; lat: number; lon: number;
  confidence: Confidence; tier: 1 | 2 | 3; note: string; alt?: string[]; onWater?: boolean;
  labelSide?: 'right' | 'left' | 'below';
  image?: PlaceImage;
}

/** An openly licensed photo of a place, shown with full attribution. */
export interface PlaceImage {
  src: string; width: number; height: number; alt: string; caption: string;
  credit: string; license: string; licenseUrl: string; sourceUrl: string; changes?: string;
}

export interface Character {
  id: string; name: string; role: string; side: string;
  token: boolean; color?: string; initial?: string;
}

export interface Kanda { id: string; name: string; meaning: string }

export interface StoryEvent {
  id: string; order: number; kanda: string; location: string; title: string;
  present: string[]; text: string; significance: string; source: string;
  place?: { char: string; at: string }[];
  moves?: { char: string; from: string; to: string; mode: MoveMode }[];
  exit?: string[];
  /** Construct something along a route (e.g. the Setu), drawn progressively and kept afterwards. */
  build?: { from: string; to: string };
  /** A token visibly carries an item during this event. */
  carry?: { char: string; item: 'mountain' };
  /** Something supernatural happens: shown with a sparkle effect. */
  magic?: boolean;
  /** A festival moment (Diwali): diyas are lit around the location. */
  celebrate?: boolean;
  /** Atmosphere at the location once the event is reached (battle sparks, fire, petals, ...). */
  fx?: FxTheme;
  /** Photo for this event's card (overrides the location's photo). */
  image?: PlaceImage;
}

export interface Content {
  locations: Map<string, Location>;
  characters: Map<string, Character>;
  kandas: Kanda[];
  events: StoryEvent[];
}

export async function loadContent(): Promise<Content> {
  const get = async (f: string) => {
    const res = await fetch(`${import.meta.env.BASE_URL}data/${f}`);
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    return res.json();
  };
  const [l, c, e] = await Promise.all([get('locations.json'), get('characters.json'), get('events.json')]);
  return {
    locations: new Map((l.locations as Location[]).map(x => [x.id, x])),
    characters: new Map((c.characters as Character[]).map(x => [x.id, x])),
    kandas: e.kandas,
    events: e.events,
  };
}
