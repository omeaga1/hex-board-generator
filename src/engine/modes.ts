import type { BoardSize, HarborKind, LandmarkKind, Mode, Resource, Shape } from './types'

/*
 * Every supported game mode, described only by its components: which board outline it uses,
 * which terrain tiles, number tokens and harbors go into it, and any extra pieces.
 * Island-map counts are this app's own balanced setups for random maps, not copies of printed scenarios.
 */

const rep = <T,>(v: T, n: number): T[] => Array(n).fill(v)
type BySize<T> = Record<BoardSize, T>

export const BASE_TILES: BySize<Resource[]> = {
  '3-4': [...rep<Resource>('forest', 4), ...rep<Resource>('pasture', 4), ...rep<Resource>('fields', 4),
    ...rep<Resource>('hills', 3), ...rep<Resource>('mountains', 3), 'desert'],
  '5-6': [...rep<Resource>('forest', 6), ...rep<Resource>('pasture', 6), ...rep<Resource>('fields', 6),
    ...rep<Resource>('hills', 5), ...rep<Resource>('mountains', 5), ...rep<Resource>('desert', 2)],
}

export const BASE_NUMBERS: BySize<number[]> = {
  '3-4': [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
  '5-6': [2, 2, ...rep(3, 3), ...rep(4, 3), ...rep(5, 3), ...rep(6, 3), ...rep(8, 3), ...rep(9, 3),
    ...rep(10, 3), ...rep(11, 3), 12, 12],
}

export const BASE_HARBORS: BySize<HarborKind[]> = {
  '3-4': [...rep<HarborKind>('any', 4), 'forest', 'pasture', 'fields', 'hills', 'mountains'],
  '5-6': [...rep<HarborKind>('any', 5), 'forest', 'pasture', 'pasture', 'fields', 'hills', 'mountains'],
}

/**
 * The 3-4 player border only fits together one way, so its harbors never move. Listed in the order of
 * FRAME_HARBORS in layout.ts: clockwise from the upper-left side. Other boards shuffle their harbors.
 */
export const PRINTED_HARBORS: Partial<Record<Shape, HarborKind[]>> = {
  'base-3-4': ['any', 'any', 'hills', 'forest', 'any', 'fields', 'mountains', 'any', 'pasture'],
}

/** Land for random island maps: every resource, plus gold fields. */
const ISLAND_TILES: BySize<Resource[]> = {
  '3-4': [...rep<Resource>('forest', 4), ...rep<Resource>('pasture', 4), ...rep<Resource>('fields', 4),
    ...rep<Resource>('hills', 4), ...rep<Resource>('mountains', 4), ...rep<Resource>('gold', 2), 'desert'],
  '5-6': [...rep<Resource>('forest', 6), ...rep<Resource>('pasture', 6), ...rep<Resource>('fields', 6),
    ...rep<Resource>('hills', 5), ...rep<Resource>('mountains', 5), ...rep<Resource>('gold', 3), 'desert'],
}
const ISLAND_NUMBERS: BySize<number[]> = {
  '3-4': [2, 3, 3, ...rep(4, 3), ...rep(5, 3), 6, 6, 8, 8, ...rep(9, 3), ...rep(10, 3), 11, 11, 12],
  '5-6': [2, 2, ...rep(3, 3), ...rep(4, 4), ...rep(5, 3), ...rep(6, 3), ...rep(8, 3), ...rep(9, 4),
    ...rep(10, 4), ...rep(11, 3), 12, 12],
}

export interface ModeDef {
  id: Mode
  name: string
  group: string
  /** one line shown under the picker */
  note: string
  shape: BySize<Shape>
  tiles: BySize<Resource[]>
  numbers: BySize<number[]>
  harbors: BySize<HarborKind[]>
  /** land is grown into separate islands inside a sea frame */
  islands?: { count: BySize<[number, number]>; mainShare: number; mainAt: 'center' | 'west' }
  /** fog covers everything beyond the home island */
  fog?: boolean
  /** the (first) desert sits in the middle, with this landmark on it */
  centerLandmark?: LandmarkKind
  /** extra landmarks dropped on a random tile of a terrain */
  sites?: { kind: LandmarkKind; on: Resource }[]
  /** fishing-ground numbers along the coast */
  fisheries?: BySize<number[]>
  rivers?: BySize<number>
}

const baseShape: BySize<Shape> = { '3-4': 'base-3-4', '5-6': 'base-5-6' }
const seaShape: BySize<Shape> = { '3-4': 'sea-3-4', '5-6': 'sea-5-6' }
const classic = { shape: baseShape, tiles: BASE_TILES, numbers: BASE_NUMBERS, harbors: BASE_HARBORS }
const lakeTiles: BySize<Resource[]> = {
  '3-4': BASE_TILES['3-4'].map((r) => (r === 'desert' ? 'lake' : r)),
  '5-6': BASE_TILES['5-6'].map((r, i, a) => (r === 'desert' && a.indexOf('desert') === i ? 'lake' : r)),
}

const T_B = 'Traders & Barbarians'

export const MODE_DEFS: Record<Mode, ModeDef> = {
  base: { id: 'base', name: 'Base game', group: 'Base game', note: 'The classic island.', ...classic },
  'cities-knights': {
    id: 'cities-knights', name: 'Cities & Knights', group: 'Cities & Knights',
    note: 'Plays on the classic island. Fair number spread matters more here, since cities make commodities.', ...classic,
  },
  seafarers: {
    id: 'seafarers', name: 'Seafarers: random islands', group: 'Seafarers',
    note: 'A main island and smaller islands across open sea, with gold fields that pay any resource.',
    shape: seaShape, tiles: ISLAND_TILES, numbers: ISLAND_NUMBERS, harbors: BASE_HARBORS,
    islands: { count: { '3-4': [3, 4], '5-6': [4, 5] }, mainShare: 0.5, mainAt: 'center' },
  },
  'explorers-pirates': {
    id: 'explorers-pirates', name: 'Explorers & Pirates', group: 'Explorers & Pirates',
    note: 'Start on the home island. Everything else is hidden under fog until a ship explores it.',
    shape: seaShape, tiles: ISLAND_TILES, numbers: ISLAND_NUMBERS,
    harbors: { '3-4': ['any', 'any', 'forest', 'pasture', 'fields', 'hills', 'mountains'], '5-6': ['any', 'any', 'any', 'forest', 'pasture', 'fields', 'hills', 'mountains'] },
    islands: { count: { '3-4': [4, 5], '5-6': [5, 6] }, mainShare: 0.45, mainAt: 'west' }, fog: true,
  },
  fishermen: {
    id: 'fishermen', name: 'The Fishermen', group: T_B,
    note: 'A lake replaces the desert and pays fish on 2, 3, 11 and 12. Fishing grounds sit along the coast.',
    ...classic, tiles: lakeTiles, fisheries: { '3-4': [4, 5, 6, 8, 9, 10], '5-6': [4, 5, 6, 8, 9, 10, 5, 9] },
  },
  rivers: {
    id: 'rivers', name: 'The Rivers', group: T_B,
    note: 'Rivers run from the hills to the sea. Building beside them earns gold.', ...classic, rivers: { '3-4': 2, '5-6': 3 },
  },
  caravans: {
    id: 'caravans', name: 'The Caravans', group: T_B,
    note: 'The oasis sits in the middle. Caravan routes lead out from it.', ...classic, centerLandmark: 'oasis',
  },
  barbarians: {
    id: 'barbarians', name: 'Barbarian Attack', group: T_B,
    note: 'The castle holds the middle. Barbarians land on the coast.', ...classic, centerLandmark: 'castle',
  },
  'traders-barbarians': {
    id: 'traders-barbarians', name: 'Traders & Barbarians', group: T_B,
    note: 'The castle in the middle, a glassworks on the hills and a quarry in the mountains.', ...classic,
    centerLandmark: 'castle', sites: [{ kind: 'glassworks', on: 'hills' }, { kind: 'quarry', on: 'mountains' }],
  },
}
