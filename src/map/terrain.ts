// Terrain types. Ids are stable — they are stored in map.json (Session 2).
export const Terrain = {
  Ocean: 0,
  Coast: 1,
  Plains: 2,
  Grassland: 3,
  Forest: 4,
  Hills: 5,
  Mountains: 6,
  Snow: 7,
  Desert: 8,
} as const;
export type Terrain = (typeof Terrain)[keyof typeof Terrain];

export const TERRAIN_COLOR: Record<Terrain, number> = {
  [Terrain.Ocean]: 0x1f4e79,
  [Terrain.Coast]: 0x3a7fb5,
  [Terrain.Plains]: 0xc9b77a,
  [Terrain.Grassland]: 0x7fa650,
  [Terrain.Forest]: 0x3f7a3a,
  [Terrain.Hills]: 0x9c8a5a,
  [Terrain.Mountains]: 0x7d7468,
  [Terrain.Snow]: 0xe8eef2,
  [Terrain.Desert]: 0xe0c98a,
};

export const TERRAIN_NAME: Record<Terrain, string> = {
  [Terrain.Ocean]: 'Ocean',
  [Terrain.Coast]: 'Coast',
  [Terrain.Plains]: 'Plains',
  [Terrain.Grassland]: 'Grassland',
  [Terrain.Forest]: 'Forest',
  [Terrain.Hills]: 'Hills',
  [Terrain.Mountains]: 'Mountains',
  [Terrain.Snow]: 'Snow',
  [Terrain.Desert]: 'Desert',
};

export function isWater(t: Terrain): boolean {
  return t === Terrain.Ocean || t === Terrain.Coast;
}
