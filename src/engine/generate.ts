import { getLayout } from './layout'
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

export const HARBOR_SET: Record<BoardSize, HarborKind[]> = {
  '3-4': [...rep<HarborKind>('any', 4), 'forest', 'pasture', 'fields', 'hills', 'mountains'],
  '5-6': [...rep<HarborKind>('any', 5), 'forest', 'pasture', 'pasture', 'fields', 'hills', 'mountains'],
}

// ---------- rule costs (0 means every rule is met) ----------

function resourceCost(layout: Layout, res: Resource[], o: Options): number {
  if (!o.noSameResourceAdjacent) return 0
  let cost = 0
  for (const h of layout.hexes) {
    const r = res[h.id]
    if (r === 'desert') continue
    for (const n of h.neighbors) if (n > h.id && res[n] === r) cost++
  }
  return cost
}

const PIPS = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1]
const RES_INDEX: Record<Resource, number> = { forest: 0, pasture: 1, fields: 2, hills: 3, mountains: 4, desert: -1 }

/** Precomputed neighbor pairs so the cost function stays fast inside the search loop. */
const pairCache = new WeakMap<Layout, Int16Array>()
function pairsOf(layout: Layout): Int16Array {
  let p = pairCache.get(layout)
  if (p) return p
  const pairs: number[] = []
  for (const h of layout.hexes) for (const n of h.neighbors) if (n > h.id) pairs.push(h.id, n)
  p = Int16Array.from(pairs)
  pairCache.set(layout, p)
  return p
}

function numberCost(layout: Layout, res: Resource[], nums: (number | null)[], o: Options): number {
  const pairs = pairsOf(layout)
  let cost = 0
  for (let i = 0; i < pairs.length; i += 2) {
    const n = nums[pairs[i]], m = nums[pairs[i + 1]]
    if (n == null || m == null) continue
    if (o.noAdjacent68 && (n === 6 || n === 8) && (m === 6 || m === 8)) cost += 3
    if (o.noSameNumberAdjacent && n === m) cost++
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
  return cost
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

// Rules dropped in this order if a board can't be satisfied (in practice this doesn't happen).
const RELAX_ORDER: (keyof Options)[] = ['resourceEquity', 'noSameResourceAdjacent', 'noSameNumberAdjacent', 'noAdjacent68']

export function generate(seed: string, options: Options): Board {
  const layout = getLayout(options.size)
  const rng = rngFromSeed(`${seed}|${options.size}`)
  let o = { ...options }
  const relaxed: string[] = []
  let attempts = 0
  const allHexes = layout.hexes.map((h) => h.id)

  for (;;) {
    for (let i = 0; i < 10; i++) {
      attempts++
      const res = repair(shuffle(TILE_SET[o.size], rng), allHexes, (r) => resourceCost(layout, r, o), rng, 3000)
      if (!res) continue
      for (let j = 0; j < 3; j++) {
        // Deal the tokens onto producing tiles, then swap tokens between those tiles until every rule holds.
        const deck = shuffle(NUMBER_SET[o.size], rng)
        let t = 0
        const nums = res.map((r) => (r === 'desert' ? null : deck[t++]))
        const numbered = res.flatMap((r, k) => (r === 'desert' ? [] : [k]))
        const fixed = repair(nums, numbered, (ns) => numberCost(layout, res, ns, o), rng, 5000)
        if (!fixed) continue
        const tiles: Tile[] = res.map((resource, hex) => ({ hex, resource, number: fixed[hex] }))
        const kinds = shuffle(HARBOR_SET[o.size], rng)
        const harbors: Harbor[] = layout.harborSlots.map((slot, k) => ({ edge: layout.coast[slot], kind: kinds[k] }))
        return { seed, options, layout, tiles, harbors, attempts, relaxed }
      }
    }
    const next = RELAX_ORDER.find((k) => o[k] === true)
    if (!next) throw new Error('Could not generate a board')
    relaxed.push(next)
    o = { ...o, [next]: false }
  }
}
