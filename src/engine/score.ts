import type { Layout, Producing, Tile } from './types'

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
    if (t.resource === 'desert') continue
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
  spread: number
  topSpot: number
  hotPairs: number
}

/** A simple fairness score: penalizes uneven resources, monster spots, and clustered high numbers. */
export function balance(layout: Layout, tiles: Tile[]): BalanceReport {
  const spread = resourceSpread(tiles)
  const topSpot = Math.max(...intersectionPips(layout, tiles).values())
  let hotPairs = 0
  for (const h of layout.hexes) for (const n of h.neighbors) {
    if (n > h.id && pips(tiles[h.id].number) >= 4 && pips(tiles[n].number) >= 4) hotPairs++
  }
  const raw = 100 - 18 * spread - 7 * Math.max(0, topSpot - 11) - 4 * hotPairs
  return { score: Math.round(Math.max(0, Math.min(100, raw))), spread, topSpot, hotPairs }
}
