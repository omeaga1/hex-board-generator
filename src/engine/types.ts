export type Producing = 'forest' | 'pasture' | 'fields' | 'hills' | 'mountains'
/** Everything a hex can hold. `gold` pays any resource; `lake` replaces the desert in the Fishermen setup. */
export type Resource = Producing | 'desert' | 'gold' | 'lake' | 'sea'
export type HarborKind = 'any' | Producing
export type BoardSize = '3-4' | '5-6'

export const MODES = [
  'base', 'cities-knights', 'seafarers', 'explorers-pirates',
  'fishermen', 'rivers', 'caravans', 'barbarians', 'traders-barbarians',
] as const
export type Mode = (typeof MODES)[number]

/** Board outlines: the classic hexagon island, or a wider rectangle of sea for island maps. */
export type Shape = 'base-3-4' | 'base-5-6' | 'sea-3-4' | 'sea-5-6'

export interface Hex {
  id: number
  row: number
  col: number
  x: number
  y: number
  neighbors: number[]
  corners: string[] // vertex keys, clockwise from top
  coastal: boolean // on the outside of the grid
}

export interface Edge {
  a: string
  b: string
  hex: number
  /** angle of the edge midpoint around the board center, for ordering the coastline */
  angle: number
}

export interface Layout {
  shape: Shape
  hexes: Hex[]
  vertices: Map<string, { x: number; y: number; hexes: number[] }>
  coast: Edge[] // outer edges of the grid, ordered clockwise
  harborSlots: number[] // indexes into coast, at the printed frame's harbor spots (base boards only)
  center: number // the hex nearest the middle
  width: number
  height: number
}

export interface Tile {
  hex: number
  resource: Resource
  number: number | null
  /** face down under fog until explored (Explorers & Pirates) */
  hidden?: boolean
}

export interface Harbor {
  edge: Edge
  kind: HarborKind
}

export type LandmarkKind = 'castle' | 'oasis' | 'glassworks' | 'quarry'

export interface Board {
  seed: string
  options: Options
  layout: Layout
  tiles: Tile[]
  harbors: Harbor[]
  /** island id per hex (-1 for sea) on island maps, otherwise null */
  islands: number[] | null
  /** fishing grounds off a coastal corner, each with its own number (Fishermen) */
  fisheries: { vertex: string; hex: number; number: number }[]
  /** rivers, each a run of vertex keys from inland down to the sea (Rivers) */
  rivers: string[][]
  landmarks: { hex: number; kind: LandmarkKind }[]
  attempts: number
  /** rules that could not be met and were relaxed */
  relaxed: string[]
}

export interface Options {
  mode: Mode
  size: BoardSize
  /** 6s and 8s never sit on touching tiles */
  noAdjacent68: boolean
  /** the same number never sits on two touching tiles */
  noSameNumberAdjacent: boolean
  /** the same terrain never sits on two touching tiles */
  noSameResourceAdjacent: boolean
  /** every resource gets a fair share of the good numbers */
  resourceEquity: boolean
  /** show what is under the fog (Explorers & Pirates) */
  revealFog: boolean
}

export const DEFAULT_OPTIONS: Options = {
  mode: 'base',
  size: '3-4',
  noAdjacent68: true,
  noSameNumberAdjacent: true,
  noSameResourceAdjacent: false,
  resourceEquity: true,
  revealFog: false,
}
