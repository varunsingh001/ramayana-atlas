import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { lonLatToPixel } from '../hex.ts';
import type { LabelLayer } from '../map/labels.ts';
import type { Location } from './content.ts';
import { FONT } from '../fonts.ts';
import { txLoc } from '../i18n/i18n.ts';

const TIER_MIN_ZOOM = { 1: 0, 2: 0.55, 3: 1.6 } as const;

/**
 * Location pins: filled = widely accepted, ringed = traditional, hollow = speculative.
 * Pin and label are clickable; onSelect receives the location.
 */
export function addLocationPins(layer: LabelLayer, locations: Iterable<Location>, onSelect: (loc: Location) => void): void {
  for (const loc of locations) {
    const pin = new Container();
    pin.position.copyFrom(lonLatToPixel(loc.lon, loc.lat));
    const g = new Graphics().circle(0, 0, 5);
    if (loc.confidence === 'widely-accepted') g.fill(0xffd166).stroke({ width: 1.5, color: 0x5a2a00 });
    else if (loc.confidence === 'traditional') g.fill(0xffd166).stroke({ width: 2.5, color: 0x8a3b00 });
    else g.fill({ color: 0xffd166, alpha: 0.15 }).stroke({ width: 2, color: 0xffd166 });
    pin.addChild(g);

    const label = new Text({
      text: '',
      resolution: 2,
      style: {
        fill: 0xffffff, fontSize: loc.tier === 1 ? 13.5 : 11.5, fontWeight: loc.tier === 1 ? '600' : '500',
        fontFamily: FONT, padding: 4, stroke: { color: 0x14100a, width: 3, alpha: 0.8, join: 'round' },
      },
    });
    pin.addChild(label);

    const sync = () => {
      const name = txLoc(loc).name;
      label.text = name;
      if (loc.labelSide === 'left') label.position.set(-8 - label.width, -8);
      else if (loc.labelSide === 'below') label.position.set(-label.width / 2, 6);
      else label.position.set(8, -8);
      // generous hit area covering the pin and its label (large enough for finger taps)
      const b = label.getLocalBounds();
      const x0 = Math.min(-14, label.x + b.x - 4), y0 = Math.min(-14, label.y + b.y - 4);
      const x1 = Math.max(14, label.x + b.x + b.width + 4), y1 = Math.max(14, label.y + b.y + b.height + 4);
      pin.hitArea = new Rectangle(x0, y0, x1 - x0, y1 - y0);
      pin.label = name;
    };
    sync();
    layer.onRefresh(sync);

    pin.eventMode = 'static';
    pin.cursor = 'pointer';
    pin.on('pointertap', e => { e.stopPropagation(); onSelect(loc); });
    // hover: enlarge the pin and warm the label so it's clear the place is clickable
    pin.on('pointerover', () => { g.scale.set(1.5); label.style.fill = 0xffe08a; });
    pin.on('pointerout', () => { g.scale.set(1); label.style.fill = 0xffffff; });

    layer.add(pin, TIER_MIN_ZOOM[loc.tier]);
  }
}
