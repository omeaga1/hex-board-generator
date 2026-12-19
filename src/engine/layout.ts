import type { Edge, Hex, Layout, Shape } from './types'

export const HEX_SIZE = 50 // center to corner
const W = Math.sqrt(3) * HEX_SIZE
const ROW_H = 1.5 * HEX_SIZE

/** Hexes per row. Island maps are a rectangle of sea (rows alternate long and short). */
export const ROWS: Record<Shape, number[]> = {
  'base-3-4': [3, 4, 5, 4, 3],
  'base-5-6': [3, 4, 5, 6, 5, 4, 3],
  'sea-3-4': [9, 8, 9, 8, 9, 8, 9],
  'sea-5-6': [10, 9, 10, 9, 10, 9, 10, 9, 10],
}

const HARBOR_COUNT: Record<Shape, number> = { 'base-3-4': 9, 'base-5-6': 11, 'sea-3-4': 9, 'sea-5-6': 11 }

const key = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`

const cache = new Map<Shape, Layout>()

export function getLayout(shape: Shape): Layout {
  const hit = cache.get(shape)
  if (hit) return hit
  const rows = ROWS[shape]
  const widest = Math.max(...rows)
  const hexes: Hex[] = []
  const vertices: Layout['vertices'] = new Map()
  rows.forEach((count, row) => {
    const offset = ((widest - count) * W) / 2
    for (let col = 0; col < count; col++) {
      const x = offset + col * W + W / 2
      const y = row * ROW_H + HEX_SIZE
      const id = hexes.length
      const corners: string[] = []
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 90)
        const vx = x + HEX_SIZE * Math.cos(a)
        const vy = y + HEX_SIZE * Math.sin(a)
        const k = key(vx, vy)
        corners.push(k)
        const v = vertices.get(k) ?? { x: vx, y: vy, hexes: [] }
        v.hexes.push(id)
        vertices.set(k, v)
      }
      hexes.push({ id, row, col, x, y, neighbors: [], corners, coastal: false })
    }
  })
  for (const h of hexes) {
    h.neighbors = hexes.filter((o) => o !== h && Math.hypot(o.x - h.x, o.y - h.y) < W * 1.1).map((o) => o.id)
    h.coastal = h.neighbors.length < 6
  }
  const width = widest * W
  const height = (rows.length - 1) * ROW_H + 2 * HEX_SIZE
  const cx = width / 2
  const cy = height / 2

  // Coast edges: hex edges that belong to only one hex.
  const edgeCount = new Map<string, number>()
  const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
  for (const h of hexes) for (let i = 0; i < 6; i++) {
    const k = edgeKey(h.corners[i], h.corners[(i + 1) % 6])
    edgeCount.set(k, (edgeCount.get(k) ?? 0) + 1)
  }
  const coast: Edge[] = []
  for (const h of hexes) for (let i = 0; i < 6; i++) {
    const a = h.corners[i]
    const b = h.corners[(i + 1) % 6]
    if (edgeCount.get(edgeKey(a, b)) !== 1) continue
    const va = vertices.get(a)!
    const vb = vertices.get(b)!
    const angle = Math.atan2((va.y + vb.y) / 2 - cy, (va.x + vb.x) / 2 - cx)
    coast.push({ a, b, hex: h.id, angle })
  }
  coast.sort((p, q) => p.angle - q.angle)

  // Spread harbors evenly around the coast, like the printed frame does.
  const n = HARBOR_COUNT[shape]
  const step = coast.length / n
  const harborSlots = Array.from({ length: n }, (_, i) => Math.floor(i * step + step / 2) % coast.length)

  let center = 0
  for (const h of hexes) if (Math.hypot(h.x - cx, h.y - cy) < Math.hypot(hexes[center].x - cx, hexes[center].y - cy)) center = h.id

  const layout: Layout = { shape, hexes, vertices, coast, harborSlots, center, width, height }
  cache.set(shape, layout)
  return layout
}
