import type { UlamId } from './plants';

export type CollectibleId =
  | 'water'
  | 'pot'
  | 'fire'
  | 'pan'
  | 'oil'
  | 'ladle'
  | 'blender'
  | 'star_anise'
  | 'pestle_and_mortar';

export interface CollectibleMeta {
  id: CollectibleId;
  label: string;
  colorIcon: string;
  outlineIcon: string;
}

export const COLLECTIBLE_META: Record<CollectibleId, CollectibleMeta> = {
  water: {
    id: 'water',
    label: 'Water',
    colorIcon: './assets/sprites/items/water.png',
    outlineIcon: './assets/sprites/items/water-outline.png',
  },
  pot: {
    id: 'pot',
    label: 'Pot',
    colorIcon: './assets/sprites/items/pot.png',
    outlineIcon: './assets/sprites/items/pot-outline.png',
  },
  fire: {
    id: 'fire',
    label: 'Fire',
    colorIcon: './assets/sprites/items/fire.png',
    outlineIcon: './assets/sprites/items/fire-outline.png',
  },
  pan: {
    id: 'pan',
    label: 'Frying Pan',
    colorIcon: './assets/sprites/items/pan.png',
    outlineIcon: './assets/sprites/items/pan-outline.png',
  },
  oil: {
    id: 'oil',
    label: 'Cooking Oil',
    colorIcon: './assets/sprites/items/oil.png',
    outlineIcon: './assets/sprites/items/oil-outline.png',
  },
  ladle: {
    id: 'ladle',
    label: 'Ladle',
    colorIcon: './assets/sprites/items/ladle.png',
    outlineIcon: './assets/sprites/items/ladle-outline.png',
  },
  blender: {
    id: 'blender',
    label: 'Blender',
    colorIcon: './assets/sprites/items/blender.png',
    outlineIcon: './assets/sprites/items/blender-outline.png',
  },
  star_anise: {
    id: 'star_anise',
    label: 'Star Anise',
    colorIcon: './assets/sprites/items/star_anise.png',
    outlineIcon: './assets/sprites/items/star_anise-outline.png',
  },
  pestle_and_mortar: {
    id: 'pestle_and_mortar',
    label: 'Pestle & Mortar',
    colorIcon: './assets/sprites/items/pestle_and_mortar.png',
    outlineIcon: './assets/sprites/items/pestle_and_mortar-outline.png',
  },
};

export interface PlatformDef {
  /** Tile column (48px per tile) */
  col: number;
  /** Tile row from top (0..11; ground top is row 9 = y 432) */
  row: number;
  /** Width in tiles */
  width: number;
  /** Height in tiles (1 = floating ledge, 3 = solid ground down to bottom) */
  height: number;
}

export interface WaterZoneDef {
  col: number;
  width: number;
  /** Surface row (default 9.35 -> y = 448) */
  row?: number;
}

export interface CollectiblePlacement {
  id: CollectibleId;
  /** Center X in tile units */
  col: number;
  /** Center Y in tile units */
  row: number;
}

export interface PestPlacement {
  type: 'snail' | 'whitefly';
  /** Patrol start X in tiles */
  minCol: number;
  /** Patrol end X in tiles */
  maxCol: number;
  /** For snail: top of the platform row it walks on; for whitefly: hover center row */
  row: number;
  speed: number;
  startDir?: 1 | -1;
}

export interface PropPlacement {
  type: 'tree' | 'rock' | 'signpost' | 'flag';
  col: number;
  /** Bottom resting row (e.g., 9 = sits on ground) */
  row: number;
  scale?: number;
}

export interface LevelConfig {
  id: 1 | 2 | 3;
  method: 'boiling' | 'frying' | 'soup';
  methodDisplay: string;
  label: string;
  hudText: string;
  requiredItems: CollectibleId[];
  rewards: UlamId[];
  requiredPests: ('snail' | 'whitefly')[];
  worldCols: number;
  spawn: { col: number; row: number };
  safeCheckpoints: { col: number; row: number }[];
  platforms: PlatformDef[];
  waterZones: WaterZoneDef[];
  collectibles: CollectiblePlacement[];
  pests: PestPlacement[];
  props: PropPlacement[];
  chest: { col: number; row: number };
}

export const TILE_SIZE = 48;
export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 540;

/**
 * All jump gaps <= 3 tiles (144px) and vertical rises <= 2 tiles (96px),
 * comfortably reachable with jump height ~120px and horizontal span ~208px.
 */
export const LEVELS: LevelConfig[] = [
  // =========================================================================
  // LEVEL 1 — BOILING (REBUS): Water + Pot -> Sabah Snake Grass
  // Opening screen matches storyboard: green ground, water gap, raised grassy
  // platform with floating Water droplet, then stepping platforms to Pot,
  // easy-to-avoid Snail patrol, and Treasure Chest.
  // =========================================================================
  {
    id: 1,
    method: 'boiling',
    methodDisplay: 'Boiling',
    label: 'Rebus',
    hudText: 'Find this item to complete level 1',
    requiredItems: ['water', 'pot'],
    rewards: ['sabah_snake_grass'],
    requiredPests: ['snail'],
    worldCols: 56,
    spawn: { col: 2.5, row: 7.5 },
    safeCheckpoints: [
      { col: 2.5, row: 7.5 },
      { col: 15, row: 7.5 },
      { col: 28, row: 7.5 },
      { col: 44, row: 7.5 },
    ],
    platforms: [
      // Starting forest meadow (cols 0..8)
      { col: 0, row: 9, width: 9, height: 3 },
      // Storyboard raised platform above water gap holding Water droplet
      { col: 10, row: 7, width: 4, height: 1 },
      // Mid-level meadow (cols 14..24)
      { col: 14, row: 9, width: 11, height: 3 },
      // Gentle stepped ledges leading to the Pot
      { col: 17, row: 7, width: 3, height: 1 },
      { col: 21, row: 5, width: 4, height: 1 },
      // Bridge islands over second small stream (cols 25..27)
      { col: 27, row: 9, width: 14, height: 3 },
      // Overhead optional shortcut ledge above snail patrol
      { col: 32, row: 7, width: 4, height: 1 },
      // Final clearing after third gentle stream (cols 41..42)
      { col: 43, row: 9, width: 13, height: 3 },
      // Treasure dais
      { col: 48, row: 8, width: 5, height: 1 },
    ],
    waterZones: [
      { col: 9, width: 5 },
      { col: 25, width: 2 },
      { col: 41, width: 2 },
    ],
    collectibles: [
      { id: 'water', col: 12, row: 5.7 },
      { id: 'pot', col: 23, row: 3.7 },
    ],
    pests: [
      // Easy-to-avoid snail patrol later in the route (not in opening scene)
      { type: 'snail', minCol: 30, maxCol: 38.5, row: 9, speed: 52, startDir: -1 },
    ],
    props: [
      { type: 'signpost', col: 5.8, row: 9 },
      { type: 'tree', col: 1.1, row: 9, scale: 1.5 },
      { type: 'rock', col: 7.4, row: 9, scale: 0.9 },
      { type: 'tree', col: 15.2, row: 9, scale: 1.6 },
      { type: 'rock', col: 28.2, row: 9, scale: 0.85 },
      { type: 'tree', col: 44.5, row: 9, scale: 1.5 },
      { type: 'flag', col: 46.8, row: 9, scale: 0.16 },
      { type: 'tree', col: 53.6, row: 9, scale: 1.7 },
    ],
    chest: { col: 50.5, row: 8 },
  },

  // =========================================================================
  // LEVEL 2 — FRYING (GORENG): Fire + Pan + Oil -> Winged Bean, Brazilian Spinach
  // Longer route, more raised platforms, water gaps, readable Whitefly patrols.
  // =========================================================================
  {
    id: 2,
    method: 'frying',
    methodDisplay: 'Frying',
    label: 'Goreng',
    hudText: 'Find this item to complete level 2',
    requiredItems: ['fire', 'pan', 'oil'],
    rewards: ['winged_bean', 'brazilian_spinach'],
    requiredPests: ['whitefly'],
    worldCols: 68,
    spawn: { col: 2.5, row: 7.5 },
    safeCheckpoints: [
      { col: 2.5, row: 7.5 },
      { col: 18, row: 7.5 },
      { col: 34, row: 7.5 },
      { col: 52, row: 7.5 },
    ],
    platforms: [
      // Start terrace
      { col: 0, row: 9, width: 8, height: 3 },
      // First stepping-stone water crossing -> Fire on high perch
      { col: 10, row: 8, width: 3, height: 1 },
      { col: 13, row: 6, width: 3, height: 1 },
      // Central meadow 1 (cols 16..27)
      { col: 16, row: 9, width: 12, height: 3 },
      // Upper route over first whitefly -> Frying Pan
      { col: 20, row: 7, width: 3, height: 1 },
      { col: 24, row: 5, width: 4, height: 1 },
      // Water chasm with two mid-air islands (cols 28..32)
      { col: 29, row: 8, width: 3, height: 1 },
      // Central meadow 2 (cols 33..45)
      { col: 33, row: 9, width: 13, height: 3 },
      { col: 36, row: 7, width: 4, height: 1 },
      // Elevated platform chain -> Cooking Oil
      { col: 42, row: 6, width: 3, height: 1 },
      { col: 46, row: 5, width: 4, height: 1 },
      // Water gap (cols 46..50)
      { col: 48, row: 8, width: 2, height: 1 },
      // Final forest stretch (cols 51..67)
      { col: 51, row: 9, width: 17, height: 3 },
      { col: 55, row: 7, width: 3, height: 1 },
      { col: 60, row: 8, width: 5, height: 1 },
    ],
    waterZones: [
      { col: 8, width: 8 },
      { col: 28, width: 5 },
      { col: 46, width: 5 },
    ],
    collectibles: [
      { id: 'fire', col: 14.5, row: 4.7 },
      { id: 'pan', col: 26, row: 3.7 },
      { id: 'oil', col: 48, row: 3.7 },
    ],
    pests: [
      // Whitefly patrols: clearly airborne with room to pass under or over
      { type: 'whitefly', minCol: 18.5, maxCol: 26, row: 7.4, speed: 78, startDir: 1 },
      { type: 'whitefly', minCol: 35, maxCol: 43.5, row: 5.5, speed: 86, startDir: -1 },
      { type: 'whitefly', minCol: 53, maxCol: 58.5, row: 7.2, speed: 80, startDir: -1 },
    ],
    props: [
      { type: 'tree', col: 1.2, row: 9, scale: 1.6 },
      { type: 'signpost', col: 6.2, row: 9 },
      { type: 'rock', col: 17.2, row: 9, scale: 0.9 },
      { type: 'tree', col: 34, row: 9, scale: 1.5 },
      { type: 'rock', col: 44.2, row: 9, scale: 0.95 },
      { type: 'flag', col: 58.5, row: 9, scale: 0.16 },
      { type: 'tree', col: 65.5, row: 9, scale: 1.7 },
    ],
    chest: { col: 62.5, row: 8 },
  },

  // =========================================================================
  // LEVEL 3 — SOUP / BROTH (KUAH): Ladle + Blender + Star Anise + Pestle & Mortar
  // -> Vietnamese Coriander, King's Salad (5/5 total)
  // Both Snail (ground) and Whitefly (airborne) pests present and avoidable!
  // =========================================================================
  {
    id: 3,
    method: 'soup',
    methodDisplay: 'Soup / Broth',
    label: 'Kuah',
    hudText: 'Find this item to complete level 3',
    requiredItems: ['ladle', 'blender', 'star_anise', 'pestle_and_mortar'],
    rewards: ['vietnamese_coriander', 'kings_salad'],
    requiredPests: ['snail', 'whitefly'],
    worldCols: 80,
    spawn: { col: 2.5, row: 7.5 },
    safeCheckpoints: [
      { col: 2.5, row: 7.5 },
      { col: 20, row: 7.5 },
      { col: 40, row: 7.5 },
      { col: 59, row: 7.5 },
    ],
    platforms: [
      // Opening forest grove with first snail ahead
      { col: 0, row: 9, width: 12, height: 3 },
      { col: 6, row: 7, width: 3, height: 1 },
      // Water gap 1 (cols 12..17) with island -> Ladle
      { col: 13, row: 8, width: 3, height: 1 },
      { col: 15, row: 6, width: 3, height: 1 },
      // Terrace 2 (cols 18..31) with snail & whitefly -> Blender
      { col: 18, row: 9, width: 14, height: 3 },
      { col: 22, row: 7, width: 3, height: 1 },
      { col: 26, row: 5, width: 4, height: 1 },
      // Water gap 2 (cols 32..37) with stepping ledges
      { col: 33, row: 8, width: 2, height: 1 },
      { col: 36, row: 7, width: 2, height: 1 },
      // Terrace 3 (cols 38..52) -> Star Anise up high, snail below
      { col: 38, row: 9, width: 15, height: 3 },
      { col: 41, row: 7, width: 3, height: 1 },
      { col: 45, row: 5, width: 4, height: 1 },
      // Water gap 3 (cols 53..57) -> stepping stones
      { col: 54, row: 8, width: 3, height: 1 },
      // Terrace 4 (cols 58..79) -> Pestle & Mortar then Treasure Chest
      { col: 58, row: 9, width: 22, height: 3 },
      { col: 61, row: 7, width: 3, height: 1 },
      { col: 65, row: 5, width: 4, height: 1 },
      // Final treasure platform
      { col: 72, row: 8, width: 5, height: 1 },
    ],
    waterZones: [
      { col: 12, width: 6 },
      { col: 32, width: 6 },
      { col: 53, width: 5 },
    ],
    collectibles: [
      { id: 'ladle', col: 16.5, row: 4.7 },
      { id: 'blender', col: 28, row: 3.7 },
      { id: 'star_anise', col: 47, row: 3.7 },
      { id: 'pestle_and_mortar', col: 67, row: 3.7 },
    ],
    pests: [
      // Ground snails (slow predictable patrol)
      { type: 'snail', minCol: 5.5, maxCol: 10.5, row: 9, speed: 54, startDir: -1 },
      { type: 'snail', minCol: 21, maxCol: 29.5, row: 9, speed: 58, startDir: 1 },
      { type: 'snail', minCol: 42, maxCol: 50.5, row: 9, speed: 60, startDir: -1 },
      // Airborne whiteflies (readable horizontal patrol)
      { type: 'whitefly', minCol: 19, maxCol: 26, row: 5.8, speed: 82, startDir: 1 },
      { type: 'whitefly', minCol: 39.5, maxCol: 46, row: 6.2, speed: 88, startDir: -1 },
      { type: 'whitefly', minCol: 60.5, maxCol: 69, row: 7.3, speed: 84, startDir: 1 },
    ],
    props: [
      { type: 'tree', col: 1.0, row: 9, scale: 1.6 },
      { type: 'rock', col: 4.2, row: 9, scale: 0.9 },
      { type: 'signpost', col: 10.8, row: 9 },
      { type: 'rock', col: 19.2, row: 9, scale: 0.9 },
      { type: 'tree', col: 30.5, row: 9, scale: 1.5 },
      { type: 'rock', col: 39.2, row: 9, scale: 1.0 },
      { type: 'tree', col: 51.2, row: 9, scale: 1.5 },
      { type: 'rock', col: 59.3, row: 9, scale: 0.9 },
      { type: 'flag', col: 70.5, row: 9, scale: 0.16 },
      { type: 'tree', col: 77.6, row: 9, scale: 1.75 },
    ],
    chest: { col: 74.5, row: 8 },
  },
];

export function getLevelConfig(id: 1 | 2 | 3): LevelConfig {
  const found = LEVELS.find((lvl) => lvl.id === id);
  if (!found) throw new Error(`Unknown level ${id}`);
  return found;
}
