import { HEX_SIZE, getLayout } from './layout'
import { MODE_DEFS, PRINTED_HARBORS, type ModeDef } from './modes'
import { rngFromSeed, shuffle, type Rng } from './rng'
import type { Board, BoardSize, Edge, Harbor, HarborKind, Layout, Options, Resource, Tile } from './types'

export { BASE_HARBORS as HARBOR_SET, BASE_NUMBERS as NUMBER_SET, BASE_TILES as TILE_SET } from './modes'

/** Tiles that take a number token. */
export const isNumbered = (r: Resource) => r !== 'desert' && r !== 'lake' && r !== 'sea'
/** Tiles that are land. */
export const isLand = (r: Resource) => r !== 'sea'

// ---------- rule costs (0 means every rule is met) ----------

function resourceCost(layout: Layout, res: Resource[], o: Options): number {
  if (!o.noSameResourceAdjacent) return 0
  let cost = 0
  for (const h of layout.hexes) {
    const r = res[h.id]
    if (!isNumbered(r)) continue
    for (const n of h.neighbors) if (n > h.id && res[n] === r) cost++
  }
  return cost
}

/** Where special tiles must sit for a mode (center desert, gold away from the home island). */
function placeCost(layout: Layout, def: ModeDef, res: Resource[], islands: number[] | null): number {
  let cost = 0
  if (def.centerLandmark && res[layout.center] !== 'desert') cost += 5
  if (islands) for (let i = 0; i < res.length; i++) if (res[i] === 'gold' && islands[i] === 0) cost += 2
  return cost
}

const PIPS = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1]
const RES_INDEX: Record<Resource, number> = { forest: 0, pasture: 1, fields: 2, hills: 3, mountains: 4, desert: -1, gold: -1, lake: -1, sea: -1 }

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
  // gold pays any resource, so it never gets a 6 or an 8
  for (let i = 0; i < res.length; i++) if (res[i] === 'gold' && (nums[i] === 6 || nums[i] === 8)) cost += 2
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

// ---------- island maps ----------

/**
 * Grow separate islands inside the sea frame. Island 0 is the main (or home) island.
 * Islands never touch, so there is always open sea between them. Returns island id per hex, -1 for sea.
 */
function growIslands(layout: Layout, def: ModeDef, size: BoardSize, rng: Rng): number[] | null {
  const spec = def.islands!
  const total = def.tiles[size].length
  const [lo, hi] = spec.count[size]
  const k = lo + Math.floor(rng() * (hi - lo + 1))
  const main = Math.round(total * spec.mainShare)
  const sizes = [main, ...Array(k - 1).fill(3)]
  for (let left = total - main - 3 * (k - 1); left > 0; left--) sizes[1 + Math.floor(rng() * (k - 1))]++

  const owner = Array(layout.hexes.length).fill(-1)
  const blocked = (h: number, i: number) =>
    owner[h] !== -1 || layout.hexes[h].neighbors.some((n) => owner[n] !== -1 && owner[n] !== i)
  const cx = layout.width / 2, cy = layout.height / 2

  for (let i = 0; i < k; i++) {
    let starts = layout.hexes.filter((h) => !blocked(h.id, i) && !h.coastal)
    if (i === 0) {
      starts = starts.filter((h) => spec.mainAt === 'center'
        ? Math.hypot(h.x - cx, h.y - cy) < HEX_SIZE * 2.2
        : h.x < layout.width * 0.3 && Math.abs(h.y - cy) < HEX_SIZE * 1.6)
    } else {
      // keep smaller islands a little away from the main one so the sea between reads clearly
      const far = starts.filter((h) => !h.neighbors.some((n) => layout.hexes[n].neighbors.some((m) => owner[m] !== -1)))
      if (far.length) starts = far
    }
    if (!starts.length) return null
    let done = false
    for (let tryStart = 0; tryStart < 6 && !done; tryStart++) {
      const cells = [starts[Math.floor(rng() * starts.length)].id]
      owner[cells[0]] = i
      done = true
      for (let grown = 1; grown < sizes[i]; grown++) {
        const frontier: number[] = [], weight: number[] = []
        for (const h of layout.hexes) {
          if (blocked(h.id, i) || !h.neighbors.some((n) => owner[n] === i)) continue
          const touching = h.neighbors.filter((n) => owner[n] === i).length
          frontier.push(h.id)
          weight.push(touching * touching * (h.coastal ? 0.3 : 1)) // compact shapes, mostly clear of the frame
        }
        if (!frontier.length) { done = false; break }
        let r = rng() * weight.reduce((a, b) => a + b, 0), pick = 0
        while (r > weight[pick] && pick < frontier.length - 1) r -= weight[pick++]
        owner[frontier[pick]] = i
        cells.push(frontier[pick])
      }
      if (!done) for (const c of cells) owner[c] = -1 // stuck in a corner: clear it and start this island elsewhere
    }
    if (!done) return null
  }
  return owner
}

const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
const edgeCache = new WeakMap<Layout, Map<string, number[]>>()
function hexesByEdge(layout: Layout): Map<string, number[]> {
  let m = edgeCache.get(layout)
  if (m) return m
  m = new Map()
  for (const h of layout.hexes) for (let i = 0; i < 6; i++) {
    const k = edgeKey(h.corners[i], h.corners[(i + 1) % 6])
    m.set(k, [...(m.get(k) ?? []), h.id])
  }
  edgeCache.set(layout, m)
  return m
}

/** Harbors on island coasts: spread out, at most one per tile, never sharing a corner. */
function islandHarbors(layout: Layout, res: Resource[], islands: number[], kinds: HarborKind[], rng: Rng, homeOnly: boolean): Harbor[] {
  const byEdge = hexesByEdge(layout)
  const cx = layout.width / 2, cy = layout.height / 2
  const cands: { edge: Edge; mx: number; my: number; open: boolean }[] = []
  for (const h of layout.hexes) {
    if (islands[h.id] < 0 || (homeOnly && islands[h.id] !== 0)) continue
    for (let i = 0; i < 6; i++) {
      const a = h.corners[i], b = h.corners[(i + 1) % 6]
      const other = byEdge.get(edgeKey(a, b))!.find((o) => o !== h.id)
      if (other != null && res[other] !== 'sea') continue
      const va = layout.vertices.get(a)!, vb = layout.vertices.get(b)!
      const mx = (va.x + vb.x) / 2, my = (va.y + vb.y) / 2
      cands.push({ edge: { a, b, hex: h.id, angle: Math.atan2(my - cy, mx - cx) }, mx, my, open: other != null })
    }
  }
  // prefer harbors facing open water inside the frame; edges against the frame are a fallback
  const mixed = shuffle(cands, rng)
  const order = [...mixed.filter((c) => c.open), ...mixed.filter((c) => !c.open)]
  const want = kinds.length
  let picked: typeof cands = []
  for (let gap = HEX_SIZE * 3; gap > 0 && picked.length < want; gap -= HEX_SIZE * 0.5) {
    picked = []
    const corners = new Set<string>(), hexes = new Set<number>()
    for (const c of order) {
      if (picked.length === want) break
      if (corners.has(c.edge.a) || corners.has(c.edge.b) || hexes.has(c.edge.hex)) continue
      if (picked.some((p) => Math.hypot(p.mx - c.mx, p.my - c.my) < gap)) continue
      picked.push(c)
      corners.add(c.edge.a); corners.add(c.edge.b); hexes.add(c.edge.hex)
    }
  }
  const ks = shuffle(kinds, rng)
  return picked.sort((p, q) => p.edge.angle - q.edge.angle).map((p, i) => ({ edge: p.edge, kind: ks[i] }))
}

// ---------- extra pieces ----------

/**
 * Fishing grounds off the outward-pointing corners of the coast, evenly spread, each with a number.
 * Corners next to a harbor are used only if there are not enough others.
 */
function fishingGrounds(layout: Layout, harbors: Harbor[], numbers: number[], rng: Rng): Board['fisheries'] {
  const cx = layout.width / 2, cy = layout.height / 2
  const harborCorners = new Set(harbors.flatMap((h) => [h.edge.a, h.edge.b]))
  const harborEdges = new Set(harbors.map((h) => edgeKey(h.edge.a, h.edge.b)))
  const tips = [...layout.vertices].filter(([, v]) => v.hexes.length === 1).map(([k, v]) => {
    const h = layout.hexes[v.hexes[0]]
    const i = h.corners.indexOf(k)
    const sides = [edgeKey(h.corners[(i + 5) % 6], k), edgeKey(k, h.corners[(i + 1) % 6])]
    return { vertex: k, hex: h.id, angle: Math.atan2(v.y - cy, v.x - cx), clear: !harborCorners.has(k) && !sides.some((e) => harborEdges.has(e)) }
  }).sort((a, b) => a.angle - b.angle)
  const clear = tips.filter((t) => t.clear)
  const pool = clear.length >= numbers.length ? clear : [...clear, ...tips.filter((t) => !t.clear && !harborCorners.has(t.vertex))].sort((a, b) => a.angle - b.angle)
  const step = pool.length / numbers.length
  const start = Math.floor(rng() * step)
  return shuffle(numbers, rng).map((number, i) => {
    const t = pool[Math.floor(start + i * step) % pool.length]
    return { vertex: t.vertex, hex: t.hex, number }
  })
}

/** Rivers along tile edges, from inland (by the hills or mountains if possible) down to the coast. */
function makeRivers(layout: Layout, res: Resource[], count: number, rng: Rng): string[][] | null {
  const adj = new Map<string, Set<string>>()
  for (const h of layout.hexes) for (let i = 0; i < 6; i++) {
    const a = h.corners[i], b = h.corners[(i + 1) % 6]
    if (!adj.has(a)) adj.set(a, new Set())
    if (!adj.has(b)) adj.set(b, new Set())
    adj.get(a)!.add(b); adj.get(b)!.add(a)
  }
  const dist = new Map<string, number>()
  let queue = [...layout.vertices].filter(([, v]) => v.hexes.length < 3).map(([k]) => k)
  queue.forEach((k) => dist.set(k, 0))
  for (let d = 1; queue.length; d++) {
    const next: string[] = []
    for (const k of queue) for (const n of adj.get(k)!) if (!dist.has(n)) { dist.set(n, d); next.push(n) }
    queue = next
  }
  const used = new Set<string>()
  const near = (k: string) => used.has(k) || [...adj.get(k)!].some((n) => used.has(n))
  const rivers: string[][] = []
  for (let r = 0; r < count; r++) {
    let river: string[] | null = null
    for (let t = 0; t < 40 && !river; t++) {
      let starts = [...dist].filter(([k, d]) => d >= 2 && !near(k)).map(([k]) => k)
      const upland = starts.filter((k) => layout.vertices.get(k)!.hexes.some((h) => res[h] === 'hills' || res[h] === 'mountains'))
      if (upland.length) starts = upland
      if (!starts.length) return null
      const path = [starts[Math.floor(rng() * starts.length)]]
      while (dist.get(path[path.length - 1])! > 0) {
        const cur = path[path.length - 1]
        const opts = [...adj.get(cur)!].filter((n) => !path.includes(n) && !near(n))
        const down = opts.filter((n) => dist.get(n)! < dist.get(cur)!)
        const level = opts.filter((n) => dist.get(n)! === dist.get(cur)!)
        const pool = level.length && path.length < 6 && rng() < 0.3 ? level : down
        if (!pool.length) break
        path.push(pool[Math.floor(rng() * pool.length)])
      }
      if (dist.get(path[path.length - 1]) === 0 && path.length >= 3) river = path
    }
    if (!river) return null
    river.forEach((k) => used.add(k))
    rivers.push(river)
  }
  return rivers
}

// Rules dropped in this order if a board can't be satisfied (in practice this doesn't happen).
const RELAX_ORDER = ['resourceEquity', 'noSameResourceAdjacent', 'noSameNumberAdjacent', 'noAdjacent68'] as const

export function generate(seed: string, options: Options): Board {
  const def = MODE_DEFS[options.mode] ?? MODE_DEFS.base
  const size = options.size
  const layout = getLayout(def.shape[size])
  // base boards keep their original seed string, so links made before game modes existed still match
  const rng = rngFromSeed(def.id === 'base' ? `${seed}|${size}` : `${seed}|${size}|${def.id}`)
  let o = { ...options }
  const relaxed: string[] = []
  let attempts = 0

  for (;;) {
    for (let i = 0; i < 12; i++) {
      attempts++
      const islands = def.islands ? growIslands(layout, def, size, rng) : null
      if (def.islands && !islands) continue
      const land = layout.hexes.map((h) => h.id).filter((h) => !islands || islands[h] >= 0)
      const deal = shuffle(def.tiles[size], rng)
      const start: Resource[] = layout.hexes.map(() => 'sea')
      land.forEach((h, k) => (start[h] = deal[k]))
      const res = repair(start, land, (r) => resourceCost(layout, r, o) + placeCost(layout, def, r, islands), rng, 3000)
      if (!res) continue
      for (let j = 0; j < 3; j++) {
        // Deal the tokens onto producing tiles, then swap tokens between those tiles until every rule holds.
        const deck = shuffle(def.numbers[size], rng)
        let t = 0
        const nums = res.map((r) => (isNumbered(r) ? deck[t++] : null))
        const numbered = res.flatMap((r, k) => (isNumbered(r) ? [k] : []))
        const fixed = repair(nums, numbered, (ns) => numberCost(layout, res, ns, o), rng, 6000)
        if (!fixed) continue

        const harbors: Harbor[] = islands
          ? islandHarbors(layout, res, islands, def.harbors[size], rng, !!def.fog)
          : (() => {
              // always shuffle, even when the printed order wins, so old links keep the same tiles and numbers
              const shuffled = shuffle(def.harbors[size], rng)
              const kinds = PRINTED_HARBORS[layout.shape] ?? shuffled
              return layout.harborSlots.map((slot, k) => ({ edge: layout.coast[slot], kind: kinds[k] }))
            })()
        const rivers = def.rivers ? makeRivers(layout, res, def.rivers[size], rng) : []
        if (!rivers) continue

        // fog: everything but the home island and the water lapping it starts face down
        const visible = (h: number) => !islands || islands[h] === 0 ||
          (islands[h] < 0 && layout.hexes[h].neighbors.some((n) => islands[n] === 0))
        const tiles: Tile[] = res.map((resource, hex) => ({
          hex, resource, number: fixed[hex], ...(def.fog && !visible(hex) ? { hidden: true } : {}),
        }))

        const landmarks: Board['landmarks'] = []
        if (def.centerLandmark) landmarks.push({ hex: layout.center, kind: def.centerLandmark })
        for (const s of def.sites ?? []) {
          const spots = tiles.filter((x) => x.resource === s.on && !landmarks.some((l) => l.hex === x.hex))
          if (spots.length) landmarks.push({ hex: spots[Math.floor(rng() * spots.length)].hex, kind: s.kind })
        }
        const fisheries = def.fisheries ? fishingGrounds(layout, harbors, def.fisheries[size], rng) : []
        return { seed, options, layout, tiles, harbors, islands, fisheries, rivers, landmarks, attempts, relaxed }
      }
    }
    const next = RELAX_ORDER.find((k) => o[k] === true)
    if (!next) throw new Error('Could not generate a board')
    relaxed.push(next)
    o = { ...o, [next]: false }
  }
}
