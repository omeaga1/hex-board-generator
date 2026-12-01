import { HEX_SIZE } from './engine/layout'
import { pips, rankSpots } from './engine/score'
import type { Board, HarborKind, Resource } from './engine/types'

/*
 * All artwork here is original: simple hand-built SVG shapes in the
 * familiar table color conventions, so the screen matches the physical pieces.
 */

export const BASE: Record<Resource, [string, string]> = {
  forest: ['#3f8a4c', '#255c33'],
  pasture: ['#b7dd7a', '#86b84f'],
  fields: ['#f4d662', '#d9a92c'],
  hills: ['#df7a4a', '#b0502a'],
  mountains: ['#a6adb8', '#6f7784'],
  desert: ['#f0e2b6', '#d8c38c'],
}

const DEFS = `
<defs>
  ${Object.entries(BASE).map(([r, [a, b]]) => `
  <radialGradient id="g-${r}" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}
  <radialGradient id="g-sea" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#3f86b8"/><stop offset="1" stop-color="#1f5784"/></radialGradient>
  <radialGradient id="g-token" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#eadcbc"/></radialGradient>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#000" flood-opacity=".35"/></filter>

  <symbol id="i-forest" viewBox="-10 -12 20 24" overflow="visible">
    <rect x="-1.4" y="5" width="2.8" height="5" rx=".6" fill="#5b3a1e"/>
    <path d="M0-11 7 0H-7Z" fill="#1d4d2b"/><path d="M0-6 8.5 6.5h-17Z" fill="#23603a"/>
    <path d="M0-6 8.5 6.5H0Z" fill="#1a4a2a" opacity=".5"/>
  </symbol>
  <symbol id="i-pasture" viewBox="-10 -8 20 16" overflow="visible">
    <path d="M-5 3v4M-1 3v4M3 3v4" stroke="#3b3b3b" stroke-width="1.4" stroke-linecap="round"/>
    <ellipse cx="-1" cy="0" rx="7" ry="4.6" fill="#fbfbf4"/>
    <circle cx="-5" cy="-2" r="2.6" fill="#fbfbf4"/><circle cx="2.5" cy="-2.4" r="2.8" fill="#fbfbf4"/>
    <ellipse cx="7" cy="-1" rx="2.6" ry="2.1" fill="#3b3b3b"/>
  </symbol>
  <symbol id="i-fields" viewBox="-8 -12 16 24" overflow="visible">
    <path d="M0 11V-6M-4 11 -2-3M4 11 2-3" stroke="#a87b16" stroke-width="1.1" fill="none"/>
    ${[-9, -6, -3, 0].map((y) => `<ellipse cx="-1.6" cy="${y}" rx="1.4" ry="2.4" transform="rotate(-25 -1.6 ${y})" fill="#c48d14"/><ellipse cx="1.6" cy="${y}" rx="1.4" ry="2.4" transform="rotate(25 1.6 ${y})" fill="#c48d14"/>`).join('')}
  </symbol>
  <symbol id="i-hills" viewBox="-10 -8 20 16" overflow="visible">
    <path d="M-10 7Q-4-7 2 1Q6-4 10 7Z" fill="#a4471f"/>
    <g fill="#7e3214" stroke="#e8a27c" stroke-width=".5">
      <rect x="-4" y="1.5" width="4.4" height="2.4"/><rect x=".6" y="1.5" width="4.4" height="2.4"/><rect x="-1.8" y="-1" width="4.4" height="2.4"/>
    </g>
  </symbol>
  <symbol id="i-mountains" viewBox="-11 -10 22 20" overflow="visible">
    <path d="M-11 8-3-7 5 8Z" fill="#5d6470"/><path d="M-1 8 5-3 11 8Z" fill="#4b515b"/>
    <path d="M-3-7-5.6-2.2-3.6-3.6-2-1.6-.4-3.4Z" fill="#fff"/><path d="M5-3 3.6-.4 5 -1.4 6.4-.4Z" fill="#fff"/>
  </symbol>
  <symbol id="i-desert" viewBox="-10 -10 20 20" overflow="visible">
    <path d="M-10 6Q-4 1 1 5T10 4" stroke="#c7a964" stroke-width="1.4" fill="none"/>
    <path d="M2-6v12M2-1H-1V-4M2 1H5V-3" stroke="#6f9a4a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  </symbol>
  <symbol id="i-any" viewBox="-8 -8 16 16" overflow="visible">
    <circle r="6.5" fill="none" stroke="#7a6a4a" stroke-width="1.3"/><path d="M0-6.5V6.5M-6.5 0H6.5" stroke="#7a6a4a" stroke-width="1"/>
  </symbol>
</defs>`

// Decor positions around the number token, per resource.
const DECOR: Record<Resource, { n: number; r: number; s: number }> = {
  forest: { n: 7, r: 31, s: 17 },
  pasture: { n: 4, r: 30, s: 15 },
  fields: { n: 7, r: 31, s: 15 },
  hills: { n: 4, r: 30, s: 17 },
  mountains: { n: 4, r: 29, s: 20 },
  desert: { n: 3, r: 22, s: 22 },
}

function decor(res: Resource, x: number, y: number, id: number): string {
  const { n, r, s } = DECOR[res]
  let out = ''
  const start = ((id * 37) % 60) * (Math.PI / 180)
  for (let i = 0; i < n; i++) {
    const a = start + (i / n) * Math.PI * 2
    const jitter = ((id * 13 + i * 7) % 5) - 2
    const px = x + Math.cos(a) * (r + jitter)
    const py = y + Math.sin(a) * (r + jitter) * 0.92
    out += `<use href="#i-${res}" x="${(px - s / 2).toFixed(1)}" y="${(py - s / 2).toFixed(1)}" width="${s}" height="${s}"/>`
  }
  if (res === 'desert') out = `<use href="#i-desert" x="${x - 18}" y="${y - 18}" width="36" height="36"/>`
  return out
}

const hexPoints = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90)
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')

const HARBOR_LABEL: Record<HarborKind, string> = {
  any: '3:1', forest: '2:1', pasture: '2:1', fields: '2:1', hills: '2:1', mountains: '2:1',
}

export interface RenderOpts { heatmap: boolean; facedown: boolean }

const PAD = 78

export function renderBoard(b: Board, ro: RenderOpts): string {
  const { layout, tiles, harbors } = b
  const cx = layout.width / 2
  const cy = layout.height / 2
  let sea = '', sand = '', land = '', tokens = '', ports = '', heat = '', waves = ''

  // Sea frame and beach: scaled hex silhouettes behind the land.
  for (const h of layout.hexes) {
    sea += `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.62)}" fill="url(#g-sea)"/>`
    if (h.coastal) sand += `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.1)}" fill="#ecd9a6"/>`
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.2
    const rx = layout.width / 2 + HEX_SIZE * 0.95
    const ry = layout.height / 2 + HEX_SIZE * 0.95
    const x = cx + Math.cos(a) * rx
    const y = cy + Math.sin(a) * ry
    waves += `<path d="M${x - 6} ${y}q3-3 6 0t6 0" stroke="#8cc3e8" stroke-width="1.2" fill="none" opacity=".55"/>`
  }

  layout.hexes.forEach((h, i) => {
    const t = tiles[h.id]
    const delay = `style="animation-delay:${i * 22}ms"`
    land += `<g class="tile" data-i="${i}" ${delay}>
      <polygon points="${hexPoints(h.x, h.y, HEX_SIZE - 1)}" fill="url(#g-${t.resource})" stroke="#f6efe0" stroke-width="3" stroke-linejoin="round"/>
      ${decor(t.resource, h.x, h.y, h.id)}
      <g class="back"><polygon points="${hexPoints(h.x, h.y, HEX_SIZE - 1)}" fill="#e9dcb8" stroke="#f6efe0" stroke-width="3"/>
        <path d="M${h.x} ${h.y - 16}l4 12 12 4-12 4-4 12-4-12-12-4 12-4z" fill="#c8b483"/></g>
    </g>`
    if (t.number != null) {
      const hot = t.number === 6 || t.number === 8
      const ink = hot ? '#b8322a' : '#2b2b2b'
      const p = pips(t.number)
      let dots = ''
      for (let k = 0; k < p; k++) dots += `<circle cx="${h.x + (k - (p - 1) / 2) * 4.2}" cy="${h.y + 11.5}" r="1.5" fill="${ink}"/>`
      tokens += `<g class="token" ${`style="animation-delay:${300 + i * 22}ms"`}>
        <circle cx="${h.x}" cy="${h.y}" r="18.5" fill="url(#g-token)" stroke="#8a7650" stroke-width="1.2" filter="url(#shadow)"/>
        <text x="${h.x}" y="${h.y + 4.5}" text-anchor="middle" font-size="${hot ? 19 : 17}" font-weight="800" fill="${ink}" font-family="Georgia, serif">${t.number}</text>${dots}</g>`
    }
  })

  for (const hb of harbors) {
    const a = layout.vertices.get(hb.edge.a)!
    const c = layout.vertices.get(hb.edge.b)!
    const mx = (a.x + c.x) / 2
    const my = (a.y + c.y) / 2
    const d = Math.hypot(mx - cx, my - cy)
    const px = mx + ((mx - cx) / d) * HEX_SIZE * 0.78
    const py = my + ((my - cy) / d) * HEX_SIZE * 0.78
    for (const v of [a, c]) {
      // a little wooden pier: planks across a walkway
      const len = Math.hypot(px - v.x, py - v.y)
      const ux = (px - v.x) / len, uy = (py - v.y) / len
      ports += `<line x1="${v.x}" y1="${v.y}" x2="${px - ux * 14}" y2="${py - uy * 14}" stroke="#8b6a3e" stroke-width="5" stroke-linecap="round"/>`
      for (let s = 6; s < len - 14; s += 5) {
        const qx = v.x + ux * s, qy = v.y + uy * s
        ports += `<line x1="${qx - uy * 3.5}" y1="${qy + ux * 3.5}" x2="${qx + uy * 3.5}" y2="${qy - ux * 3.5}" stroke="#c49a5e" stroke-width="1.6"/>`
      }
    }
    const fill = hb.kind === 'any' ? '#fbf4e2' : BASE[hb.kind][0]
    ports += `<g filter="url(#shadow)"><circle cx="${px}" cy="${py}" r="17" fill="${fill}" stroke="#fbf4e2" stroke-width="2.5"/></g>
      <use href="#i-${hb.kind}" x="${px - 7}" y="${py - 14}" width="14" height="14"/>
      <text x="${px}" y="${py + 11}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#2b2b2b">${HARBOR_LABEL[hb.kind]}</text>`
  }

  if (ro.heatmap) {
    const all = rankSpots(layout, tiles)
    const max = all[0]?.pips ?? 1
    // Only the spots worth fighting over: within reach of the best one.
    const spots = all.filter((s) => s.pips >= Math.max(6, max - 4))
    spots.forEach((s, rank) => {
      const t = s.pips / max
      const color = `hsl(${50 - t * 50} 95% ${60 - t * 12}%)`
      heat += `<circle cx="${s.x}" cy="${s.y}" r="${3 + t * 7}" fill="${color}" stroke="#1b1b1b" stroke-width="1" opacity="${0.35 + t * 0.6}"/>`
      if (rank < 5) heat += `<text x="${s.x}" y="${s.y + 3.5}" text-anchor="middle" font-size="9" font-weight="900" fill="#1b1b1b">${s.pips}</text>`
    })
  }

  const vb = `${-PAD} ${-PAD} ${layout.width + 2 * PAD} ${layout.height + 2 * PAD}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Generated board" class="${ro.facedown ? 'facedown' : ''}">
    ${DEFS}<g>${sea}</g>${waves}<g>${sand}</g><g>${ports}</g><g>${land}</g><g>${tokens}</g><g class="heat">${heat}</g></svg>`
}
