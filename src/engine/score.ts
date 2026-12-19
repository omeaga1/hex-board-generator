import type { Layout, Producing, Resource, Tile } from './types'

const PRODUCING = new Set<Resource>(['forest', 'pasture', 'fields', 'hills', 'mountains'])

/** Dots on a number token: how many of the 36 dice outcomes roll it. */
export const pips = (n: number | null) => (n == null ? 0 : 6 - Math.abs(7 - n))

/** Total pips touching each intersection (settlement spot). */
export function intersectionPips(layout: Layout, tiles: Tile[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const [k, v] of layout.vertices) out.set(k, v.hexes.reduce((s, h) => s + pips(tiles[h].number), 0))
  return out
}

/** Average pips per tile for each resource. */
export function resourceAverages(tiles: Tile[]): Record<Producing, number> {
  const sum: Record<string, [number, number]> = {}
  for (const t of tiles) {
    if (!PRODUCING.has(t.resource)) continue
    const s = (sum[t.resource] ??= [0, 0])
    s[0] += pips(t.number)
    s[1]++
  }
  return Object.fromEntries(Object.entries(sum).map(([k, [p, n]]) => [k, p / n])) as Record<Producing, number>
}

/** Gap between the best- and worst-supplied resource, in average pips per tile. */
export function resourceSpread(tiles: Tile[]): number {
  const v = Object.values(resourceAverages(tiles))
  return Math.max(...v) - Math.min(...v)
}

export interface BalanceReport {
  score: number // 0–100, higher is fairer
  spread: number // gap in avg pips/tile between best- and worst-supplied resource
  topSpot: number // strongest settlement spot, in pips
  hotPairs: number // touching tiles that are both strong (4+ pips)
  coastShare: number // share of all pips sitting on coastal tiles, vs the share of coastal tiles
}

/**
 * A fairness score. Starts at 100 and loses points for:
 * uneven resources, a runaway best spot, clustered strong numbers,
 * and strong numbers piling up on the coast or in the middle.
 */
export function balance(layout: Layout, tiles: Tile[]): BalanceReport {
  const spread = resourceSpread(tiles)
  const topSpot = Math.max(...intersectionPips(layout, tiles).values())
  let hotPairs = 0
  for (const h of layout.hexes) for (const n of h.neighbors) {
    if (n > h.id && pips(tiles[h.id].number) >= 4 && pips(tiles[n].number) >= 4) hotPairs++
  }
  let total = 0, coast = 0, coastTiles = 0, landTiles = 0
  for (const t of tiles) {
    if (t.number == null) continue
    const p = pips(t.number)
    total += p
    landTiles++
    const h = layout.hexes[t.hex]
    if (h.coastal || h.neighbors.length < 6 || h.neighbors.some((n) => tiles[n].resource === 'sea')) { coast += p; coastTiles++ }
  }
  const coastShare = landTiles === coastTiles ? 0 : coast / total - coastTiles / landTiles
  const hotRate = hotPairs / landTiles // strong pairs per numbered tile, so both board sizes compare fairly
  const raw = 100
    - 25 * Math.max(0, spread - 0.75)
    - 7 * Math.max(0, topSpot - 11)
    - 60 * Math.max(0, hotRate - 0.2)
    - 100 * Math.max(0, Math.abs(coastShare) - 0.05)
  return { score: Math.round(Math.max(0, Math.min(100, raw))), spread, topSpot, hotPairs, coastShare }
}

/** Settlement spots ranked by pips (ties broken by resource variety). */
export function rankSpots(layout: Layout, tiles: Tile[]) {
  const ip = intersectionPips(layout, tiles)
  return [...layout.vertices.entries()]
    .map(([key, v]) => ({
      key, x: v.x, y: v.y, pips: ip.get(key)!,
      variety: new Set(v.hexes.map((h) => tiles[h].resource).filter((r) => PRODUCING.has(r) || r === 'gold')).size,
    }))
    .sort((a, b) => b.pips - a.pips || b.variety - a.variety)
}
