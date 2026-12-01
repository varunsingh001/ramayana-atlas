// Small hand-drawn figure ("doll") for each character token. Original vector art built from simple
// shapes; local origin is the figure's middle, feet at y≈14, crown tip at y≈-20 (about 34 px tall).

import { Graphics } from 'pixi.js';

const INK = 0x1a1208;
const GOLD = 0xf2c230;
const SKIN = { fair: 0xf2c9a0, wheat: 0xd9a066, dark: 0x7a5038, blue: 0x4a7fd8, monkey: 0xc8642a, monkeyBrown: 0x8b5a2b, muzzle: 0xf1c890 };

type G = Graphics;

const outline = { width: 1, color: INK, alpha: 0.55 };

function stand(g: G, ring: number): void {
  g.ellipse(0, 14, 10, 3).fill({ color: 0x000000, alpha: 0.35 });
  g.ellipse(0, 13.5, 8.5, 2.4).fill(ring).stroke({ width: 1, color: 0xffffff, alpha: 0.9 });
}

function body(g: G, color: number, trim = GOLD, wide = 7): void {
  g.poly([-wide, 13, -5, -3, 5, -3, wide, 13]).fill(color).stroke(outline);
  g.rect(-5.4, 2.5, 10.8, 1.8).fill(trim);
}

function arms(g: G, skin: number): void {
  g.poly([-5, -2, -8, 5, -6.4, 5.6, -4, 0]).fill(skin);
  g.poly([5, -2, 8, 5, 6.4, 5.6, 4, 0]).fill(skin);
}

function head(g: G, skin: number, y = -9, r = 5.5): void {
  g.circle(0, y, r).fill(skin).stroke(outline);
}

function hair(g: G, y = -9, r = 5.6, color = 0x231a12): void {
  const pts: number[] = [];
  for (let i = 0; i <= 10; i++) { const a = Math.PI + (Math.PI * i) / 10; pts.push(r * Math.cos(a), y + r * 0.9 * Math.sin(a)); }
  g.poly(pts).fill(color);
}

function crown(g: G, y = -13.5, w = 5): void {
  g.poly([-w, y, -w, y - 4, -w / 2, y - 2, 0, y - 6, w / 2, y - 2, w, y - 4, w, y]).fill(GOLD).stroke({ width: 0.8, color: 0x7a5a00 });
}

function bow(g: G, x = 9): void {
  g.moveTo(x, -11).quadraticCurveTo(x + 6.5, 1, x, 13).stroke({ width: 1.8, color: 0x6b3e1e, cap: 'round' });
  g.moveTo(x, -11).lineTo(x, 13).stroke({ width: 0.6, color: 0xfff6dd, alpha: 0.95 });
}

function tail(g: G, color: number): void {
  g.moveTo(-5, 10).bezierCurveTo(-16, 8, -15, -12, -9, -16).bezierCurveTo(-6, -18, -4, -15, -6.5, -13.5)
    .stroke({ width: 2.2, color, cap: 'round', join: 'round' });
}

function monkeyHead(g: G, face: number, y = -9): void {
  g.circle(-5.6, y - 0.5, 2).fill(face).stroke(outline);   // ears
  g.circle(5.6, y - 0.5, 2).fill(face).stroke(outline);
  g.circle(0, y, 5.4).fill(face).stroke(outline);
  g.ellipse(0, y + 1.8, 3.6, 2.6).fill(SKIN.muzzle);
  g.circle(-1.8, y - 1.4, 0.8).fill(INK).circle(1.8, y - 1.4, 0.8).fill(INK);
}

const DRAW: Record<string, (g: G, ring: number) => void> = {
  rama(g, ring) {
    stand(g, ring); bow(g); body(g, 0xf2c230, 0xc0392b); arms(g, SKIN.blue);
    head(g, SKIN.blue); hair(g); crown(g);
  },
  lakshmana(g, ring) {
    stand(g, ring); bow(g); body(g, 0xe8873a, GOLD); arms(g, SKIN.fair);
    head(g, SKIN.fair); hair(g); crown(g, -13.5, 4.2);
  },
  shatrughna(g, ring) {
    stand(g, ring); bow(g, -9); body(g, 0x9b2c5c, GOLD); arms(g, SKIN.fair);
    head(g, SKIN.fair); hair(g); crown(g, -13.5, 4.2);
  },
  sita(g, ring) {
    stand(g, ring); body(g, 0xc2185b, GOLD, 8); arms(g, SKIN.fair);
    head(g, SKIN.fair); hair(g);
    // veil: drape from the crown of the head over the shoulders
    g.poly([-6.5, 6, -6.2, -11, -3, -15.2, 3, -15.2, 6.2, -11, 6.5, 6, 4.6, -2, 4.4, -9, -4.4, -9, -4.6, -2]).fill({ color: 0xe0457b, alpha: 0.95 });
    g.circle(0, -15, 1.2).fill(GOLD);
  },
  bharata(g, ring) {
    stand(g, ring); body(g, 0x2b9348, GOLD); arms(g, SKIN.wheat);
    head(g, SKIN.wheat); hair(g); crown(g, -13.5, 4.2);
    // the padukas (Rama's sandals) held to the chest
    g.roundRect(-4.5, -1.5, 3.6, 7, 1.6).fill(0x8d5524).stroke({ width: 0.7, color: GOLD });
    g.roundRect(0.9, -1.5, 3.6, 7, 1.6).fill(0x8d5524).stroke({ width: 0.7, color: GOLD });
  },
  vishvamitra(g, ring) {
    stand(g, ring);
    g.moveTo(9, -16).lineTo(9, 13).stroke({ width: 1.6, color: 0x7b4a1e, cap: 'round' }); // staff
    body(g, 0xd9822b, 0xf5e6c8); arms(g, SKIN.wheat);
    head(g, SKIN.wheat);
    g.poly([-4.5, -8, 0, 0, 4.5, -8, 2.5, -5.5, -2.5, -5.5]).fill(0xf4f1ea).stroke({ width: 0.6, color: INK, alpha: 0.4 }); // beard
    g.circle(0, -15.2, 2.8).fill(0x6b5a4a);                                                                              // jata bun
  },
  hanuman(g, ring) {
    stand(g, ring); tail(g, 0xb4471c);
    // mace (gada)
    g.moveTo(8.5, 12).lineTo(8.5, -6).stroke({ width: 1.6, color: 0x7b4a1e, cap: 'round' });
    g.circle(8.5, -8.5, 3.6).fill(GOLD).stroke({ width: 0.8, color: 0x7a5a00 });
    body(g, 0xd9541e, GOLD); arms(g, SKIN.monkey);
    monkeyHead(g, SKIN.monkey);
  },
  sugriva(g, ring) {
    stand(g, ring); tail(g, 0x6b4421);
    body(g, 0x6b8e23, GOLD); arms(g, SKIN.monkeyBrown);
    monkeyHead(g, SKIN.monkeyBrown); crown(g, -13.8, 4.2);
  },
  ravana(g, ring) {
    stand(g, ring);
    body(g, 0x4a0e12, GOLD, 8); arms(g, SKIN.dark);
    // ten heads: the main crowned head plus nine smaller ones fanned out behind it (five left, four right)
    const offsets = [3.6, 6.4, 9.2, 12, 14.8];
    for (const [s, n] of [[-1, 5], [1, 4]] as const) {
      for (let k = n - 1; k >= 0; k--) {
        const x = s * offsets[k], y = -9.2 - k * 0.35;
        g.circle(x, y, 3.1).fill(SKIN.dark).stroke(outline);
        g.poly([x - 2.5, y - 2.1, x, y - 4.4, x + 2.5, y - 2.1]).fill(GOLD);
      }
    }
    head(g, SKIN.dark, -9, 5.4); hair(g, -9, 5.5, 0x0d0a08);
    g.moveTo(-2.6, -6.6).quadraticCurveTo(0, -5.2, 2.6, -6.6).stroke({ width: 1, color: INK }); // moustache
    crown(g, -13.6, 4.6);
  },
};

/** Draw a character's figure; unknown characters get a generic figure in their colour. */
export function drawDoll(id: string, ring: number): Graphics {
  const g = new Graphics();
  const fn = DRAW[id];
  if (fn) fn(g, ring);
  else { stand(g, ring); body(g, ring); arms(g, SKIN.wheat); head(g, SKIN.wheat); hair(g); }
  return g;
}
