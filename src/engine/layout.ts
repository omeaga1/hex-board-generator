import type { BoardSize, Edge, Hex, Layout } from './types'

export const HEX_SIZE = 50 // center to corner
const W = Math.sqrt(3) * HEX_SIZE
const ROW_H = 1.5 * HEX_SIZE

export const ROWS: Record<BoardSize, number[]> = {
  '3-4': [3, 4, 5, 4, 3],
  '5-6': [3, 4, 5, 6, 5, 4, 3],
}

const HARBOR_COUNT: Record<BoardSize, number> = { '3-4': 9, '5-6': 11 }

const key = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`

const cache = new Map<BoardSize, Layout>()

export function getLayout(size: BoardSize): Layout {
  const hit = cache.get(size)
  if (hit) return hit
  const rows = ROWS[size]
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
  const n = HARBOR_COUNT[size]
  const step = coast.length / n
  const harborSlots = Array.from({ length: n }, (_, i) => Math.floor(i * step + step / 2) % coast.length)

  const layout: Layout = { size, hexes, vertices, coast, harborSlots, width, height }
  cache.set(size, layout)
  return layout
}

/** Hex ids in spiral order: outer ring clockwise from the top-left corner, then inward. */
export function spiralOrder(layout: Layout): number[] {
  const remaining = new Set(layout.hexes.map((h) => h.id))
  const order: number[] = []
  const cx = layout.width / 2
  const cy = layout.height / 2
  while (remaining.size) {
    const ids = [...remaining]
    const ring = ids.filter((id) => layout.hexes[id].neighbors.filter((n) => remaining.has(n)).length < 6)
    const ang = (id: number) => {
      const h = layout.hexes[id]
      // start at top-left (angle -150°), go clockwise
      let a = Math.atan2(h.y - cy, h.x - cx) + (5 * Math.PI) / 6 + 1e-6
      while (a < 0) a += 2 * Math.PI
      return a % (2 * Math.PI)
    }
    ring.sort((p, q) => ang(p) - ang(q))
    for (const id of ring) { order.push(id); remaining.delete(id) }
  }
  return order
}
