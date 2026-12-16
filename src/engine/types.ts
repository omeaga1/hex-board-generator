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
  /** 6s and 8s never sit on touching tiles */
  noAdjacent68: boolean
  /** the same number never sits on two touching tiles */
  noSameNumberAdjacent: boolean
  /** the same terrain never sits on two touching tiles */
  noSameResourceAdjacent: boolean
  /** every resource gets a fair share of the good numbers */
  resourceEquity: boolean
}

export const DEFAULT_OPTIONS: Options = {
  size: '3-4',
  noAdjacent68: true,
  noSameNumberAdjacent: true,
  noSameResourceAdjacent: false,
  resourceEquity: true,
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
