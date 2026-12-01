import { getLayout, spiralOrder } from './layout'
import { rngFromSeed, shuffle, type Rng } from './rng'
import type { Board, BoardSize, Harbor, HarborKind, Layout, Options, Resource, Tile } from './types'
import { intersectionPips, resourceSpread } from './score'

const rep = <T,>(v: T, n: number): T[] => Array(n).fill(v)

export const TILE_SET: Record<BoardSize, Resource[]> = {
  '3-4': [...rep<Resource>('forest', 4), ...rep<Resource>('pasture', 4), ...rep<Resource>('fields', 4),
    ...rep<Resource>('hills', 3), ...rep<Resource>('mountains', 3), 'desert'],
  '5-6': [...rep<Resource>('forest', 6), ...rep<Resource>('pasture', 6), ...rep<Resource>('fields', 6),
    ...rep<Resource>('hills', 5), ...rep<Resource>('mountains', 5), ...rep<Resource>('desert', 2)],
}

export const NUMBER_SET: Record<BoardSize, number[]> = {
  '3-4': [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
  '5-6': [2, 2, ...rep(3, 3), ...rep(4, 3), ...rep(5, 3), ...rep(6, 3), ...rep(8, 3), ...rep(9, 3),
    ...rep(10, 3), ...rep(11, 3), 12, 12],
}

/** The fixed token order used for the "spiral" setup on the 3–4 board. */
export const SPIRAL_TOKENS = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11]

export const HARBOR_SET: Record<BoardSize, HarborKind[]> = {
  '3-4': [...rep<HarborKind>('any', 4), 'forest', 'pasture', 'fields', 'hills', 'mountains'],
  '5-6': [...rep<HarborKind>('any', 5), 'forest', 'pasture', 'pasture', 'fields', 'hills', 'mountains'],
}

// ---------- rule costs (0 means every rule is met) ----------

function resourceCost(layout: Layout, res: Resource[], o: Options): number {
  let cost = 0
  for (const h of layout.hexes) {
    const r = res[h.id]
    if (r === 'desert') {
      if (o.desert === 'center' && h.coastal) cost += 3
      if (o.desert === 'edge' && !h.coastal) cost += 3
    } else if (o.noSameResourceAdjacent) {
      for (const n of h.neighbors) if (n > h.id && res[n] === r) cost++
    }
  }
  return cost
}

function numberCost(layout: Layout, tiles: Tile[], o: Options): number {
  let cost = 0
  for (const h of layout.hexes) {
    const n = tiles[h.id].number
    if (n == null) continue
    for (const nb of h.neighbors) {
      if (nb < h.id) continue
      const m = tiles[nb].number
      if (m == null) continue
      if (o.noAdjacent68 && (n === 6 || n === 8) && (m === 6 || m === 8)) cost += 3
      if (o.noAdjacent212 && (n === 2 || n === 12) && (m === 2 || m === 12)) cost++
      if (o.noSameNumberAdjacent && n === m) cost++
    }
  }
  if (o.maxIntersectionPips != null) {
    for (const v of intersectionPips(layout, tiles).values()) cost += Math.max(0, v - o.maxIntersectionPips)
  }
  if (o.resourceEquity) cost += Math.max(0, resourceSpread(tiles) - 1) * 4
  return cost
}

function harborsOk(tiles: Tile[], harbors: Harbor[], o: Options): boolean {
  if (!o.harborNoOwnResource) return true
  return harbors.every((h) => h.kind === 'any' || tiles[h.edge.hex].resource !== h.kind)
}

/**
 * Random-swap repair: start from a shuffle, then swap pairs and keep swaps that
 * don't make things worse. Much faster than rerolling from scratch on strict settings.
 */
function repair<T>(items: T[], swappable: number[], cost: (x: T[]) => number, rng: Rng, steps: number): T[] | null {
  let cur = cost(items)
  for (let i = 0; i < steps && cur > 0; i++) {
    const a = swappable[Math.floor(rng() * swappable.length)]
    const b = swappable[Math.floor(rng() * swappable.length)]
    if (a === b) continue
    ;[items[a], items[b]] = [items[b], items[a]]
    const next = cost(items)
    if (next <= cur || rng() < 0.002) cur = next
    else [items[a], items[b]] = [items[b], items[a]]
  }
  return cur === 0 ? items : null
}

// ---------- placement ----------

function placeNumbers(layout: Layout, res: Resource[], o: Options, rng: Rng): Tile[] {
  const tiles: Tile[] = res.map((resource, hex) => ({ hex, resource, number: null }))
  if (o.numberMode === 'spiral' && o.size === '3-4') {
    // Start the spiral at a random corner so it isn't the same board every time.
    const order = spiralOrder(layout)
    const ring = order.slice(0, 12)
    const startCorner = Math.floor(rng() * 6) * 2
    const rotated = [...ring.slice(startCorner), ...ring.slice(0, startCorner), ...order.slice(12)]
    let t = 0
    for (const id of rotated) if (res[id] !== 'desert') tiles[id].number = SPIRAL_TOKENS[t++]
  } else {
    const nums = shuffle(NUMBER_SET[o.size], rng)
    let t = 0
    for (const tile of tiles) if (tile.resource !== 'desert') tile.number = nums[t++]
  }
  return tiles
}

function placeHarbors(layout: Layout, o: Options, rng: Rng): Harbor[] {
  const kinds = shuffle(HARBOR_SET[o.size], rng)
  return layout.harborSlots.map((slot, i) => ({ edge: layout.coast[slot], kind: kinds[i] }))
}

// Rules dropped in this order if the board can't be satisfied.
const RELAX_ORDER: (keyof Options)[] = ['resourceEquity', 'maxIntersectionPips', 'noSameResourceAdjacent',
  'noAdjacent212', 'noSameNumberAdjacent', 'harborNoOwnResource']

export function generate(seed: string, options: Options): Board {
  const layout = getLayout(options.size)
  const rng = rngFromSeed(`${seed}|${options.size}`)
  let o = { ...options }
  const relaxed: string[] = []
  let attempts = 0
  const allHexes = layout.hexes.map((h) => h.id)

  for (;;) {
    for (let i = 0; i < 40; i++) {
      attempts++
      const res = repair(shuffle(TILE_SET[o.size], rng), allHexes, (r) => resourceCost(layout, r, o), rng, 3000)
      if (!res) continue
      for (let j = 0; j < 5; j++) {
        let tiles = placeNumbers(layout, res, o, rng)
        if (o.numberMode === 'spiral' && o.size === '3-4') {
          if (numberCost(layout, tiles, o) > 0) continue
        } else {
          // Swap number tokens between producing tiles only.
          const numbered = tiles.filter((t) => t.number != null).map((t) => t.hex)
          const nums = tiles.map((t) => t.number)
          const fixed = repair(nums, numbered, (ns) => numberCost(layout, withNumbers(tiles, ns), o), rng, 6000)
          if (!fixed) continue
          tiles = withNumbers(tiles, fixed)
        }
        for (let k = 0; k < 50; k++) {
          const harbors = placeHarbors(layout, o, rng)
          if (harborsOk(tiles, harbors, o)) return { seed, options, layout, tiles, harbors, attempts, relaxed }
        }
      }
    }
    const next = RELAX_ORDER.find((k) => o[k] !== false && o[k] !== null)
    if (!next) throw new Error('Could not generate a board')
    relaxed.push(next)
    o = { ...o, [next]: next === 'maxIntersectionPips' ? null : false }
  }
}

const withNumbers = (tiles: Tile[], nums: (number | null)[]): Tile[] =>
  tiles.map((t, i) => ({ ...t, number: nums[i] }))
