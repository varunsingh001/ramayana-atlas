import { Container, Graphics, Text } from 'pixi.js';
import { lonLatToPixel } from '../hex.ts';
import type { LabelLayer } from '../map/labels.ts';
import type { Location } from './content.ts';
import { FONT } from '../fonts.ts';

const TIER_MIN_ZOOM = { 1: 0, 2: 0.55, 3: 1.6 } as const;

/** Location pins: filled = widely accepted, ringed = traditional, hollow = speculative. */
export function addLocationPins(layer: LabelLayer, locations: Iterable<Location>): void {
  for (const loc of locations) {
    const pin = new Container();
    pin.position.copyFrom(lonLatToPixel(loc.lon, loc.lat));
    const g = new Graphics().circle(0, 0, 5);
    if (loc.confidence === 'widely-accepted') g.fill(0xffd166).stroke({ width: 1.5, color: 0x5a2a00 });
    else if (loc.confidence === 'traditional') g.fill(0xffd166).stroke({ width: 2.5, color: 0x8a3b00 });
    else g.fill({ color: 0xffd166, alpha: 0.15 }).stroke({ width: 2, color: 0xffd166 });
    pin.addChild(g);

    const label = new Text({
      text: loc.name,
      resolution: 2,
      style: {
        fill: 0xffffff, fontSize: loc.tier === 1 ? 13.5 : 11.5, fontWeight: loc.tier === 1 ? '600' : '500',
        fontFamily: FONT, stroke: { color: 0x14100a, width: 3, alpha: 0.8, join: 'round' },
      },
    });
    if (loc.labelSide === 'left') label.position.set(-8 - label.width, -8);
    else if (loc.labelSide === 'below') label.position.set(-label.width / 2, 6);
    else label.position.set(8, -8);
    pin.addChild(label);
    layer.add(pin, TIER_MIN_ZOOM[loc.tier]);
  }
}
