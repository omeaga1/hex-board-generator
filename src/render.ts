import { HEX_SIZE } from './engine/layout'
import { pips } from './engine/score'
import type { Board, HarborKind, Resource } from './engine/types'

// Original flat palette in the familiar table colors, so the screen matches the physical pieces.
export const COLORS: Record<Resource, string> = {
  forest: '#2f6b3a',
  pasture: '#9ccc65',
  fields: '#e8c547',
  hills: '#c8643b',
  mountains: '#8a8f98',
  desert: '#e3d3a4',
}

const HARBOR_LABEL: Record<HarborKind, string> = {
  any: '3:1', forest: '2:1', pasture: '2:1', fields: '2:1', hills: '2:1', mountains: '2:1',
}

const PAD = 70

export function renderBoard(b: Board): string {
  const { layout, tiles, harbors } = b
  const cx = layout.width / 2
  const cy = layout.height / 2
  let out = ''

  for (const h of layout.hexes) {
    const t = tiles[h.id]
    const pts = h.corners.map((k) => layout.vertices.get(k)!).map((v) => `${v.x},${v.y}`).join(' ')
    out += `<polygon points="${pts}" fill="${COLORS[t.resource]}" stroke="#f6efe0" stroke-width="3" stroke-linejoin="round"/>`
    if (t.number != null) {
      const hot = t.number === 6 || t.number === 8
      const ink = hot ? '#c0392b' : '#2b2b2b'
      out += `<circle cx="${h.x}" cy="${h.y}" r="18" fill="#f8f1e0" stroke="#5a4a32" stroke-width="1"/>`
      out += `<text x="${h.x}" y="${h.y + 4}" text-anchor="middle" font-size="17" font-weight="700" fill="${ink}">${t.number}</text>`
      const p = pips(t.number)
      for (let i = 0; i < p; i++) {
        out += `<circle cx="${h.x + (i - (p - 1) / 2) * 4}" cy="${h.y + 11}" r="1.4" fill="${ink}"/>`
      }
    }
  }

  for (const hb of harbors) {
    const a = layout.vertices.get(hb.edge.a)!
    const c = layout.vertices.get(hb.edge.b)!
    const mx = (a.x + c.x) / 2
    const my = (a.y + c.y) / 2
    const d = Math.hypot(mx - cx, my - cy)
    const px = mx + ((mx - cx) / d) * HEX_SIZE * 0.7
    const py = my + ((my - cy) / d) * HEX_SIZE * 0.7
    out += `<line x1="${a.x}" y1="${a.y}" x2="${px}" y2="${py}" stroke="#d9c7a0" stroke-width="3"/>`
    out += `<line x1="${c.x}" y1="${c.y}" x2="${px}" y2="${py}" stroke="#d9c7a0" stroke-width="3"/>`
    const fill = hb.kind === 'any' ? '#f8f1e0' : COLORS[hb.kind]
    out += `<circle cx="${px}" cy="${py}" r="16" fill="${fill}" stroke="#f6efe0" stroke-width="2"/>`
    out += `<text x="${px}" y="${py + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${hb.kind === 'any' || hb.kind === 'fields' || hb.kind === 'pasture' ? '#2b2b2b' : '#fff'}">${HARBOR_LABEL[hb.kind]}</text>`
  }

  const vb = `${-PAD} ${-PAD} ${layout.width + 2 * PAD} ${layout.height + 2 * PAD}`
  return `<svg viewBox="${vb}" role="img" aria-label="Generated board">${out}</svg>`
}
