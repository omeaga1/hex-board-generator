export type Resource = 'forest' | 'pasture' | 'fields' | 'hills' | 'mountains' | 'desert'
export type Producing = Exclude<Resource, 'desert'>
export type HarborKind = 'any' | Producing
export type BoardSize = '3-4' | '5-6'

export interface Hex {
  id: number
  row: number
  col: number
  x: number
  y: number
  neighbors: number[]
  corners: string[] // vertex keys, clockwise from top
  coastal: boolean
}

export interface Edge {
  a: string
  b: string
  hex: number
  /** angle of the edge midpoint around the board center, for ordering the coastline */
  angle: number
}

export interface Layout {
  size: BoardSize
  hexes: Hex[]
  vertices: Map<string, { x: number; y: number; hexes: number[] }>
  coast: Edge[] // ordered clockwise
  harborSlots: number[] // indexes into coast
  width: number
  height: number
}

export interface Tile {
  hex: number
  resource: Resource
  number: number | null
}

export interface Harbor {
  edge: Edge
  kind: HarborKind
}

export interface Options {
  size: BoardSize
  numberMode: 'random' | 'spiral'
  desert: 'random' | 'center' | 'edge'
  noAdjacent68: boolean
  noAdjacent212: boolean
  noSameNumberAdjacent: boolean
  noSameResourceAdjacent: boolean
  resourceEquity: boolean
  maxIntersectionPips: number | null
  harborNoOwnResource: boolean
  /** this resource only gets low-probability numbers (2, 3, 11, 12) */
  scarce: Producing | null
  /** this resource only gets strong numbers (5, 6, 8, 9) */
  rich: Producing | null
  /** where 6s and 8s may go */
  hotNumbers: 'anywhere' | 'coast' | 'inland'
  /** wild mode: every 6 and 8 must touch another 6 or 8 */
  clusterHot: boolean
}

export const DEFAULT_OPTIONS: Options = {
  size: '3-4',
  numberMode: 'random',
  desert: 'random',
  noAdjacent68: true,
  noAdjacent212: false,
  noSameNumberAdjacent: true,
  noSameResourceAdjacent: false,
  resourceEquity: false,
  maxIntersectionPips: null,
  harborNoOwnResource: false,
  scarce: null,
  rich: null,
  hotNumbers: 'anywhere',
  clusterHot: false,
}

export interface Board {
  seed: string
  options: Options
  layout: Layout
  tiles: Tile[]
  harbors: Harbor[]
  attempts: number
  /** rules that could not be met and were relaxed */
  relaxed: string[]
}
