import { getLayout, spiralOrder } from './layout'
import { rngFromSeed, shuffle, type Rng } from './rng'
import type { Board, BoardSize, Harbor, HarborKind, Layout, Options, Resource, Tile } from './types'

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

const PIPS = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1]
const RES_INDEX: Record<Resource, number> = { forest: 0, pasture: 1, fields: 2, hills: 3, mountains: 4, desert: -1 }

/** Precomputed adjacency so the cost function stays fast inside the search loop. */
interface Fast { pairs: Int16Array; spots: Int16Array[]; coastal: Uint8Array; nbrs: Int16Array[] }
const fastCache = new WeakMap<Layout, Fast>()
function fast(layout: Layout): Fast {
  let f = fastCache.get(layout)
  if (f) return f
  const pairs: number[] = []
  for (const h of layout.hexes) for (const n of h.neighbors) if (n > h.id) pairs.push(h.id, n)
  f = {
    pairs: Int16Array.from(pairs),
    spots: [...layout.vertices.values()].filter((v) => v.hexes.length > 1).map((v) => Int16Array.from(v.hexes)),
    coastal: Uint8Array.from(layout.hexes.map((h) => (h.coastal ? 1 : 0))),
    nbrs: layout.hexes.map((h) => Int16Array.from(h.neighbors)),
  }
  fastCache.set(layout, f)
  return f
}

function numberCost(layout: Layout, res: Resource[], nums: (number | null)[], o: Options): number {
  const f = fast(layout)
  let cost = 0
  for (let i = 0; i < f.pairs.length; i += 2) {
    const n = nums[f.pairs[i]], m = nums[f.pairs[i + 1]]
    if (n == null || m == null) continue
    if (o.noAdjacent68 && (n === 6 || n === 8) && (m === 6 || m === 8)) cost += 3
    if (o.noAdjacent212 && (n === 2 || n === 12) && (m === 2 || m === 12)) cost++
    if (o.noSameNumberAdjacent && n === m) cost++
  }
  if (o.maxIntersectionPips != null) {
    for (const spot of f.spots) {
      let s = 0
      for (let k = 0; k < spot.length; k++) s += PIPS[nums[spot[k]] ?? 0]
      if (s > o.maxIntersectionPips) cost += s - o.maxIntersectionPips
    }
  }
  if (o.resourceEquity) {
    const sum = [0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0]
    for (let i = 0; i < res.length; i++) {
      const r = RES_INDEX[res[i]]
      if (r < 0) continue
      sum[r] += PIPS[nums[i] ?? 0]; cnt[r]++
    }
    let lo = Infinity, hi = -Infinity
    for (let r = 0; r < 5; r++) { const v = sum[r] / cnt[r]; if (v < lo) lo = v; if (v > hi) hi = v }
    cost += Math.max(0, hi - lo - 1) * 4
  }
  for (let i = 0; i < res.length; i++) {
    const n = nums[i]
    if (n == null) continue
    const p = PIPS[n]
    if (o.scarce && res[i] === o.scarce) cost += Math.max(0, p - 2)
    if (o.rich && res[i] === o.rich) cost += Math.max(0, 4 - p)
    if (p === 5) {
      if (o.clusterHot) {
        let touch = false
        for (const nb of f.nbrs[i]) if (PIPS[nums[nb] ?? 0] === 5) { touch = true; break }
        if (!touch) cost++
      }
      if (o.hotNumbers !== 'anywhere' && (o.hotNumbers === 'coast') !== (f.coastal[i] === 1)) cost += 2
    }
  }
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
  'noAdjacent212', 'noSameNumberAdjacent', 'harborNoOwnResource', 'clusterHot', 'hotNumbers', 'rich', 'scarce']

const RELAXED_VALUE: Partial<Record<keyof Options, unknown>> = { maxIntersectionPips: null, hotNumbers: 'anywhere', rich: null, scarce: null }
const isActive = (o: Options, k: keyof Options) => o[k] !== false && o[k] !== null && o[k] !== 'anywhere'

/**
 * Rule pairs that can never both hold. "Hot clusters" needs 6s and 8s to touch, and the
 * inland hexes are too few to keep every 6 and 8 apart (3 spots for 4 tokens on the 3–4 board,
 * 5 for 6 on the 5–6 board). In both cases the player asked for the clustering or the inland
 * placement on purpose, so "no 6/8 neighbors" gives way instead of unrelated rules.
 */
export function conflicts(o: Options): (keyof Options)[] {
  return o.noAdjacent68 && (o.clusterHot || o.hotNumbers === 'inland') ? ['noAdjacent68'] : []
}

export function generate(seed: string, options: Options): Board {
  const layout = getLayout(options.size)
  const rng = rngFromSeed(`${seed}|${options.size}`)
  let o = { ...options }
  const relaxed: string[] = []
  for (const k of conflicts(o)) { relaxed.push(k); o = { ...o, [k]: false } }
  let attempts = 0
  const allHexes = layout.hexes.map((h) => h.id)

  for (;;) {
    for (let i = 0; i < 10; i++) {
      attempts++
      const res = repair(shuffle(TILE_SET[o.size], rng), allHexes, (r) => resourceCost(layout, r, o), rng, 3000)
      if (!res) continue
      for (let j = 0; j < 3; j++) {
        let tiles = placeNumbers(layout, res, o, rng)
        if (o.numberMode === 'spiral' && o.size === '3-4') {
          if (numberCost(layout, res, tiles.map((t) => t.number), o) > 0) continue
        } else {
          // Swap number tokens between producing tiles only.
          const numbered = tiles.filter((t) => t.number != null).map((t) => t.hex)
          const nums = tiles.map((t) => t.number)
          const fixed = repair(nums, numbered, (ns) => numberCost(layout, res, ns, o), rng, 5000)
          if (!fixed) continue
          tiles = withNumbers(tiles, fixed)
        }
        for (let k = 0; k < 50; k++) {
          const harbors = placeHarbors(layout, o, rng)
          if (harborsOk(tiles, harbors, o)) return { seed, options, layout, tiles, harbors, attempts, relaxed }
        }
      }
    }
    const next = RELAX_ORDER.find((k) => isActive(o, k))
    if (!next) throw new Error('Could not generate a board')
    relaxed.push(next)
    o = { ...o, [next]: next in RELAXED_VALUE ? RELAXED_VALUE[next] : false }
  }
}

const withNumbers = (tiles: Tile[], nums: (number | null)[]): Tile[] =>
  tiles.map((t, i) => ({ ...t, number: nums[i] }))
