import { HEX_SIZE } from './engine/layout'
import { pips, rankSpots } from './engine/score'
import type { Board, Layout, Tile } from './engine/types'
import { COLOR, fishIcon, hexRng, signArt } from './art'
import { SPRITE, spriteUrl, tileSprite } from './sprites'

/*
 * Board renderer. The terrain tiles are pictures of little 3D dioramas (see art/render_tiles.py), laid back
 * to front so trees and peaks stand up over the tile behind them. The frame, water, shoreline, harbors and
 * number tokens are drawn here as vectors.
 */

const defs = (src: Src) => `
<defs>
  <pattern id="p-water" patternUnits="userSpaceOnUse" width="190" height="190"><image href="${src('water')}" width="190.5" height="190.5"/></pattern>
  <radialGradient id="g-token" cx="38%" cy="28%" r="80%">
    <stop offset="0" stop-color="#fffaf0"/><stop offset=".6" stop-color="#f6ead0"/><stop offset="1" stop-color="#e2cda2"/>
  </radialGradient>
  <radialGradient id="g-drop"><stop offset=".55" stop-color="#1a0f05" stop-opacity=".5"/><stop offset="1" stop-color="#1a0f05" stop-opacity="0"/></radialGradient>
  <radialGradient id="g-deep" cx="50%" cy="50%" r="60%">
    <stop offset=".5" stop-color="#0b4a66" stop-opacity="0"/><stop offset="1" stop-color="#052c44" stop-opacity=".62"/>
  </radialGradient>
  <linearGradient id="g-rim" x1="0" y1="0" x2=".35" y2="1">
    <stop offset="0" stop-color="#a87247"/><stop offset=".45" stop-color="#7a4b2a"/><stop offset="1" stop-color="#482a15"/>
  </linearGradient>
  <filter id="landShadow" x="-10%" y="-10%" width="120%" height="125%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feOffset dx="5" dy="9"/>
    <feComponentTransfer><feFuncA type="linear" slope=".5"/></feComponentTransfer>
  </filter>
  <path id="wave" d="M-6 0q3-3 6 0t6 0" fill="none" stroke-linecap="round"/>
</defs>`

/** Where pictures come from: normally a URL, but embedded data when saving an image. */
export type Src = (name: string) => string

export const TOKEN_R = 18
/** A chunky number token centered on (x, y). */
export function tokenArt(n: number, x: number, y: number): string {
  const hot = n === 6 || n === 8
  const ink = hot ? '#b8231c' : '#2a2119'
  const p = pips(n)
  let dots = ''
  for (let k = 0; k < p; k++) dots += `<circle cx="${f(x + (k - (p - 1) / 2) * 4.3)}" cy="${f(y + 11)}" r="1.6" fill="${ink}"/>`
  return `<circle cx="${f(x)}" cy="${f(y + 2.6)}" r="${TOKEN_R}" fill="#a98a57"/>
    <circle cx="${f(x)}" cy="${f(y)}" r="${TOKEN_R}" fill="url(#g-token)" stroke="#b89a66" stroke-width=".7"/>
    <circle cx="${f(x)}" cy="${f(y)}" r="${TOKEN_R - 2.4}" fill="none" stroke="${ink}" stroke-opacity=".22" stroke-width=".7"/>
    <text x="${f(x)}" y="${f(y + 5.2)}" text-anchor="middle" font-size="${hot ? 20 : 18.5}" font-weight="700" fill="${ink}" class="num">${n}</text>${dots}`
}
const FONTS = `.num{font-family:Georgia,'Times New Roman',serif;font-variant-numeric:lining-nums}.ui{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}`
/** The same token as a stand-alone picture, for the dealing animation. */
export const tokenSvg = (n: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="176" height="176" viewBox="-22 -22 44 44"><style>${FONTS}</style>
  <defs><radialGradient id="g-token" cx="38%" cy="28%" r="80%"><stop offset="0" stop-color="#fffaf0"/><stop offset=".6" stop-color="#f6ead0"/><stop offset="1" stop-color="#e2cda2"/></radialGradient></defs>${tokenArt(n, 0, 0)}</svg>`

const f = (n: number) => n.toFixed(1)

const hexPoints = (cx: number, cy: number, r: number, flat = false) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - (flat ? 60 : 90))
    return `${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`
  }).join(' ')

type Pt = { x: number; y: number }

/**
 * The frame: a hexagon (flat on top) around the island, like the six printed frame pieces.
 * Each side sits `pad` units outside the island's furthest corner in that direction.
 */
function frameHex(points: Pt[], pad: number): Pt[] {
  const dirs = [-90, -30, 30, 90, 150, 210].map((d) => (d * Math.PI) / 180)
  const lines = dirs.map((a) => {
    const n = { x: Math.cos(a), y: Math.sin(a) }
    return { n, d: Math.max(...points.map((p) => p.x * n.x + p.y * n.y)) + pad }
  })
  // corner between consecutive sides: solve n1·p = d1, n2·p = d2
  return lines.map((l1, i) => {
    const l2 = lines[(i + 1) % 6]
    const det = l1.n.x * l2.n.y - l1.n.y * l2.n.x
    return { x: (l1.d * l2.n.y - l2.d * l1.n.y) / det, y: (l1.n.x * l2.d - l2.n.x * l1.d) / det }
  })
}

/** Shortest distance from q to the outline of a polygon. */
const toOutline = (poly: Pt[], q: Pt) => Math.min(...poly.map((a, i) => {
  const b = poly[(i + 1) % poly.length], dx = b.x - a.x, dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y)
}))

/**
 * The shoreline: every outline of the land (islands and inland water), nudged outward by an
 * almost even few units and smoothed, as one path. Drawn as sand, and stroked wide for the shallows.
 */
function coastPath({ hexes, vertices }: Layout, landIds: Set<number>, rnd: () => number): string {
  const next = new Map<string, { to: string; hex: number }[]>()
  for (const id of landIds) {
    const h = hexes[id]
    h.corners.forEach((a, i) => {
      const c = h.corners[(i + 1) % 6]
      const shared = vertices.get(a)!.hexes.some((o) => o !== id && landIds.has(o) && hexes[o].corners.includes(c))
      if (!shared) next.set(a, [...(next.get(a) ?? []), { to: c, hex: id }])
    })
  }
  let d = ''
  while (next.size) {
    const start = next.keys().next().value as string
    const pts: Pt[] = []
    let at = start
    do {
      const outs = next.get(at)
      if (!outs) break
      const e = outs.pop()!
      if (!outs.length) next.delete(at)
      const a = vertices.get(at)!, c = vertices.get(e.to)!, h = hexes[e.hex]
      const mx = (a.x + c.x) / 2 - h.x, my = (a.y + c.y) / 2 - h.y, m = Math.hypot(mx, my)
      for (const t of [0.12, 0.37, 0.63, 0.88]) {
        const out = 6 + rnd() * 1.6
        pts.push({ x: a.x + (c.x - a.x) * t + (mx / m) * out, y: a.y + (c.y - a.y) * t + (my / m) * out })
      }
      at = e.to
    } while (at !== start)
    // smooth: curve through the midpoints, using each point as a control
    const mid = (p: Pt, q: Pt) => `${f((p.x + q.x) / 2)} ${f((p.y + q.y) / 2)}`
    d += `M${mid(pts[pts.length - 1], pts[0])}` + pts.map((p, i) => `Q${f(p.x)} ${f(p.y)} ${mid(p, pts[(i + 1) % pts.length])}`).join('') + 'Z'
  }
  return d
}

/** A brass compass rose for the open sea. */
function compass(x: number, y: number, r: number): string {
  const star = (len: number, w: number, a: number) => [0, 90, 180, 270].map((k) =>
    `<g transform="rotate(${k + a})"><path d="M0 ${f(-len)}L${f(w)} ${f(-w)}L0 0Z" fill="#b98a3e"/><path d="M0 ${f(-len)}L${f(-w)} ${f(-w)}L0 0Z" fill="#f6e2ae"/></g>`).join('')
  return `<g transform="translate(${f(x)} ${f(y)})" opacity=".85">
    <circle r="${f(r * 0.7)}" fill="#0f4a7c" fill-opacity=".25" stroke="#f0d799" stroke-width="1"/><circle r="${f(r * 0.6)}" fill="none" stroke="#f0d799" stroke-width=".5" stroke-dasharray="1 2.4"/>
    ${star(r * 0.62, r * 0.13, 45)}${star(r * 0.95, r * 0.16, 0)}<circle r="${f(r * 0.07)}" fill="#6b4a1e"/></g>`
}

const inPoly = (poly: Pt[], q: Pt) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** A rectangular frame for island maps, which are laid out as a rectangle of sea. */
function frameRect(points: Pt[], pad: number): Pt[] {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y)
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
}

const P = (poly: Pt[]) => poly.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')

export interface RenderOpts {
  spots: boolean
  /** turn the wide island maps a quarter turn, so they fill an upright phone screen */
  upright?: boolean
  src?: Src
}

/** The board as SVG, plus where each piece lies so the animation can deal them out. */
export interface Piece { hex: number; sprite: string; x: number; y: number; number: number | null }
export interface Rendered { viewBox: [number, number, number, number]; scenery: string; live: string; pieces: Piece[] }

/** The same map turned a quarter turn clockwise. Ids, corners and neighbors all stay the same. */
function quarterTurn(l: Layout): Layout {
  const turn = <T extends Pt>(p: T): T => ({ ...p, x: l.height - p.y, y: p.x })
  return {
    ...l, width: l.height, height: l.width, hexes: l.hexes.map(turn),
    vertices: new Map([...l.vertices].map(([k, v]) => [k, turn(v)])),
  }
}

const PAD = 38 // width of the ocean band between the island's outermost corners and the frame
const BADGE = 17.5 // radius of a harbor badge

export function renderBoard(b: Board, ro: RenderOpts): Rendered {
  const src = ro.src ?? spriteUrl
  const { tiles, harbors } = b
  const flat = !!ro.upright && b.layout.shape.startsWith('sea')
  const layout = flat ? quarterTurn(b.layout) : b.layout
  const verts = [...layout.vertices.values()]
  const islandMap = layout.shape.startsWith('sea')
  const reveal = b.options.revealFog
  const fogged = (t: Tile) => !!t.hidden && !reveal
  // what is drawn as a tile: land, plus anything still under fog
  const drawn = layout.hexes.filter((h) => tiles[h.id].resource !== 'sea' || fogged(tiles[h.id]))
  const pieces: Piece[] = []
  let land = '', tokens = '', ports = '', heat = '', marks = '', grid = ''

  // where each harbor badge and fishing ground sits, just off the coast
  const outward = (p: Pt, from: Pt, by: number): Pt => {
    const d = Math.hypot(p.x - from.x, p.y - from.y)
    return { x: p.x + ((p.x - from.x) / d) * by, y: p.y + ((p.y - from.y) / d) * by }
  }
  const harborAt = harbors.map((hb) => {
    const a = layout.vertices.get(hb.edge.a)!, c = layout.vertices.get(hb.edge.b)!
    return outward({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 }, layout.hexes[hb.edge.hex], 30)
  })
  const fishAt = b.fisheries.map((fg) => outward(layout.vertices.get(fg.vertex)!, layout.hexes[fg.hex], 20))

  // ---- the ocean frame ----
  // Badges need clear water around them; beyond that the frame hugs the map so the tiles stay large.
  // The classic island keeps a true hexagon: on 3–4 all six sides are equal.
  const clear = [...harborAt.map((p) => ({ ...p, r: BADGE + 7 })), ...fishAt.map((p) => ({ ...p, r: 30 }))]
  const box = [...verts, ...clear.flatMap((p) => [{ x: p.x - p.r + 16, y: p.y - p.r + 16 }, { x: p.x + p.r - 16, y: p.y + p.r - 16 }])]
  const frame = (grow: number) => (islandMap ? frameRect(box, 16 + grow) : frameHex(verts, PAD + grow))
  const sea = frame(0)
  const rim = frame(9)
  const xs = rim.map((p) => p.x), ys = rim.map((p) => p.y)
  const bx = Math.min(...xs) - 4, by = Math.min(...ys) - 4
  const bw = Math.max(...xs) + 4 - bx, bh = Math.max(...ys) + 4 - by

  const rnd = hexRng(layout.hexes.length * 977)
  // fog gets no beach, so it never hints at what lies under it
  const coast = coastPath(layout, new Set(drawn.filter((h) => !fogged(tiles[h.id])).map((h) => h.id)), rnd)
  // soft-edged shallows: the same shoreline stroked from wide and faint to narrow and bright
  const steps = 18
  const shallows = Array.from({ length: steps }, (_, k) => {
    const t = k / (steps - 1) // 0 far out, 1 at the beach
    return `<path d="${coast}" stroke="hsl(${(188 - 12 * t).toFixed(0)} ${(52 + 4 * t).toFixed(0)}% ${(46 + 25 * t).toFixed(0)}%)" stroke-width="${f(78 - 58 * t)}" stroke-opacity="${(0.03 + 0.1 * t).toFixed(2)}"/>`
  }).join('')
  let ocean = `<polygon points="${P(rim)}" fill="url(#g-rim)" stroke="#2c180a" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="${P(frame(7))}" fill="none" stroke="#e0b07c" stroke-opacity=".4" stroke-width="1.2" stroke-linejoin="round"/>
    <clipPath id="c-sea"><polygon points="${P(sea)}"/></clipPath>
    <polygon points="${P(sea)}" fill="${COLOR.sea}"/><polygon points="${P(sea)}" fill="url(#p-water)"/>
    <polygon points="${P(sea)}" fill="url(#g-deep)"/>
    <g clip-path="url(#c-sea)" fill="none" stroke-linejoin="round">${shallows}
      <path d="${coast}" stroke="#fff" stroke-width="19" stroke-opacity=".38" stroke-dasharray="30 12 44 9 16 15" stroke-linecap="round"/>
      <path d="${coast}" stroke="#7ccfca" stroke-width="16.4" stroke-opacity=".9"/>
      <path d="${coast}" stroke="#fff" stroke-width="5" stroke-opacity=".85"/>
      <path d="${coast}" fill="#e9d3a0" fill-rule="evenodd" stroke="#f6e6bf" stroke-width="1.4"/>
      <polygon points="${P(sea)}" stroke="#04203a" stroke-opacity=".3" stroke-width="10"/>
    </g>
    <polygon points="${P(sea)}" fill="none" stroke="#3b2110" stroke-width="1.6" stroke-linejoin="round"/>`

  // ---- open water: a ship under sail, a compass on the island maps, and a few wave marks ----
  const spots: (Pt & { r: number })[] = []
  const room = (q: Pt) => Math.min(
    toOutline(sea, q),
    ...drawn.map((h) => Math.hypot(h.x - q.x, h.y - q.y) - HEX_SIZE - 4),
    ...clear.map((p) => Math.hypot(p.x - q.x, p.y - q.y) - p.r + 4),
    ...spots.map((p) => Math.hypot(p.x - q.x, p.y - q.y) - p.r - 40),
  )
  const roomiest = () => {
    let best = { x: 0, y: 0, r: 0 }
    for (let y = by; y < by + bh; y += 9) for (let x = bx; x < bx + bw; x += 9) {
      if (!inPoly(sea, { x, y })) continue
      const r = room({ x, y })
      if (r > best.r) best = { x, y, r }
    }
    return best
  }
  let sights = ''
  if (islandMap) {
    const c = roomiest()
    if (c.r > 24) { const r = Math.min(40, c.r); spots.push({ ...c, r }); sights += compass(c.x, c.y, r) }
  }
  for (let k = 0; k < 2; k++) {
    const c = roomiest()
    if (c.r < 15) break
    const sc = Math.min(0.95, c.r / 27)
    spots.push({ ...c, r: c.r })
    // the ship picture is 65 x 60 units with its waterline 47.5 down
    sights += `<g transform="translate(${f(c.x)} ${f(c.y + 9 * sc)}) scale(${((k ? -1 : 1) * sc).toFixed(2)} ${sc.toFixed(2)})"><ellipse cx="3" cy="4" rx="27" ry="7" fill="#04283d" opacity=".35"/><image href="${src('ship')}" x="-32.5" y="-47.5" width="65" height="60"/><path d="M-27 5q5-3 9 0t9 0 9 0 9 0 9 0 9 0" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.3" stroke-linecap="round"/></g>`
  }
  let waves = ''
  for (let y = by + 12; y < by + bh; y += 24) for (let x = bx + 12; x < bx + bw; x += 40) {
    const q = { x: x + (rnd() - 0.5) * 26, y: y + (rnd() - 0.5) * 12 }
    const k = 0.7 + rnd() * 0.5
    if (!inPoly(sea, q) || toOutline(sea, q) < 12 || spots.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < p.r + 8)) continue
    if (drawn.some((h) => Math.hypot(h.x - q.x, h.y - q.y) < HEX_SIZE * 1.42)) continue
    waves += `<use href="#wave" transform="translate(${f(q.x)} ${f(q.y)}) scale(${k.toFixed(2)})"/><use href="#wave" transform="translate(${f(q.x + 7)} ${f(q.y + 4)}) scale(${(k * 0.6).toFixed(2)})"/>`
  }
  ocean += `<g stroke="#e6f5ff" stroke-width="1.1" stroke-opacity=".3">${waves}</g>`

  // ---- terrain tiles, back to front ----
  const center = b.landmarks.find((l) => l.kind === 'castle' || l.kind === 'oasis')
  for (const h of [...layout.hexes].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const t = tiles[h.id]
    const hidden = fogged(t)
    const pts = hexPoints(h.x, h.y, HEX_SIZE - 1.4, flat)
    if (islandMap && (t.resource === 'sea' || t.hidden)) grid += `<polygon points="${pts}"${t.hidden ? ' stroke-dasharray="5 4" stroke-opacity=".55"' : ''}/>`
    if (t.resource === 'sea' && !hidden) continue
    const sprite = hidden ? tileSprite('fog', h.id, flat) : center?.hex === h.id ? `${center.kind}-0` : tileSprite(t.resource, h.id, flat)
    land += `<polygon points="${pts}" fill="${hidden ? '#8fa3b8' : COLOR[t.resource]}"/><image href="${src(sprite)}" x="${f(h.x - SPRITE.cx)}" y="${f(h.y - SPRITE.cy)}" width="${SPRITE.w}" height="${SPRITE.h}"/>`
    pieces.push({ hex: h.id, sprite, x: h.x, y: h.y, number: hidden ? null : t.number })
    if (hidden) { tokens += `<text x="${f(h.x)}" y="${f(h.y + 7)}" text-anchor="middle" font-size="27" font-weight="700" fill="#1f3244" class="num">?</text>`; continue }
    if (t.resource === 'lake') {
      tokens += `<rect x="${f(h.x - 23)}" y="${f(h.y - 6)}" width="46" height="16" rx="8" fill="#a98a57"/><rect x="${f(h.x - 23)}" y="${f(h.y - 8)}" width="46" height="16" rx="8" fill="url(#g-token)" stroke="#b89a66" stroke-width=".7"/>
        <text x="${f(h.x)}" y="${f(h.y + 3.6)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#2a2119" class="num">2 3 11 12</text>`
    }
    if (t.number != null) tokens += `<ellipse cx="${f(h.x + 2)}" cy="${f(h.y + 5)}" rx="23" ry="21" fill="url(#g-drop)"/>${tokenArt(t.number, h.x, h.y)}`
  }

  // ---- landmarks and rivers ----
  for (const l of b.landmarks) {
    const h = layout.hexes[l.hex]
    if ((l.kind === 'glassworks' || l.kind === 'quarry') && !fogged(tiles[l.hex])) marks += signArt(l.kind, h.x, h.y)
  }
  for (const river of b.rivers) {
    const pts = river.map((k) => layout.vertices.get(k)!).map((v) => `${f(v.x)},${f(v.y)}`).join(' ')
    marks = `<polyline points="${pts}" fill="none" stroke="#1d5f93" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${pts}" fill="none" stroke="#4fa8e0" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${pts}" fill="none" stroke="#d4efff" stroke-width="1" stroke-dasharray="3 7" stroke-linecap="round" opacity=".8"/>` + marks
  }

  // ---- fishing grounds: a shoal just off the coast with its own number ----
  b.fisheries.forEach((fg, k) => {
    const { x: px, y: py } = fishAt[k]
    const hot = fg.number === 6 || fg.number === 8
    ports += `<g class="fishery">
      <ellipse cx="${f(px)}" cy="${f(py)}" rx="25" ry="14" clip-path="url(#c-sea)" fill="#1f77b4" fill-opacity=".72" stroke="#fff" stroke-opacity=".9" stroke-dasharray="3 3"/>
      ${fishIcon(px - 9, py - 1, 0.62)}
      <circle cx="${f(px + 9)}" cy="${f(py)}" r="9" fill="url(#g-token)" stroke="#a88b55" stroke-width=".8"/>
      <text x="${f(px + 9)}" y="${f(py + 3.6)}" text-anchor="middle" font-size="11" font-weight="700" fill="${hot ? '#b3201c' : '#1d1a16'}" class="num">${fg.number}</text>
    </g>`
  })

  // ---- harbors: a moored ship with a trade badge, and two jetties to the settlement spots ----
  harbors.forEach((hb, k) => {
    const a = layout.vertices.get(hb.edge.a)!
    const c = layout.vertices.get(hb.edge.b)!
    const { x: px, y: py } = harborAt[k]
    for (const v of [a, c]) {
      const len = Math.hypot(px - v.x, py - v.y)
      const ux = (px - v.x) / len, uy = (py - v.y) / len
      const nx = -uy * 2.4, ny = ux * 2.4
      const end = len - 13
      if (end <= 3) continue
      ports += `<polygon points="${f(v.x + nx)},${f(v.y + ny)} ${f(v.x + ux * end + nx)},${f(v.y + uy * end + ny)} ${f(v.x + ux * end - nx)},${f(v.y + uy * end - ny)} ${f(v.x - nx)},${f(v.y - ny)}" fill="#b07f4e" stroke="#4a3019" stroke-width=".7"/>`
      for (let s = 3; s < end; s += 3.4) {
        const qx = v.x + ux * s, qy = v.y + uy * s
        ports += `<line x1="${f(qx - nx)}" y1="${f(qy - ny)}" x2="${f(qx + nx)}" y2="${f(qy + ny)}" stroke="#3e2b17" stroke-opacity=".5" stroke-width=".5"/>`
      }
    }
    const ring = hb.kind === 'any' ? '#8a5c36' : COLOR[hb.kind]
    const label = hb.kind === 'any'
      ? `<text x="0" y="4.4" text-anchor="middle" font-size="13" font-weight="800" fill="#2c1d0e" class="ui">3:1</text>`
      : `<image href="${src(`icon-${hb.kind}`)}" x="-11.5" y="-16.5" width="23" height="23"/><text x="0" y="12" text-anchor="middle" font-size="8.6" font-weight="800" fill="#2c1d0e" class="ui">2:1</text>`
    ports += `<g class="harbor" transform="translate(${f(px)} ${f(py)})">
      <circle cx="2" cy="4" r="${BADGE + 4}" fill="url(#g-drop)"/><circle cy="2.2" r="${BADGE}" fill="#2f1d0d" fill-opacity=".75"/><circle r="${BADGE}" fill="${ring}"/>
      <circle r="${BADGE - 2.6}" fill="url(#g-token)" stroke="#2f1d0d" stroke-opacity=".3" stroke-width=".6"/>
      ${label}
    </g>`
  })

  // ---- best settlement spots ----
  if (ro.spots) {
    const seen = tiles.map((t) => (fogged(t) ? { ...t, number: null } : t))
    const all = rankSpots(layout, seen)
    const max = all[0]?.pips ?? 1
    all.filter((s) => s.pips >= Math.max(6, max - 3)).forEach((s, rank) => {
      const t = s.pips / max
      heat += `<circle cx="${f(s.x)}" cy="${f(s.y)}" r="${(5.5 + t * 4).toFixed(1)}" fill="hsl(${40 - t * 40} 92% ${58 - t * 8}%)" stroke="#111" stroke-width="1"/>`
      if (rank < 6) heat += `<text x="${f(s.x)}" y="${f(s.y + 3.3)}" text-anchor="middle" font-size="9" font-weight="800" fill="#111" class="ui">${s.pips}</text>`
    })
  }

  const outline = (r: number) => drawn.map((h) => `<polygon points="${hexPoints(h.x, h.y, r, flat)}"/>`).join('')
  return {
    viewBox: [bx, by, bw, bh],
    scenery: `<style>${FONTS}</style>${defs(src)}${ocean}
      <g fill="none" stroke="#d8f0ff" stroke-opacity=".16" stroke-width="1">${grid}</g>${sights}`,
    live: `<g>${ports}</g>
      <g class="pieces"><g filter="url(#landShadow)">${outline(HEX_SIZE)}</g><g fill="#3d2c1a">${outline(HEX_SIZE - 0.4)}</g>${land}</g>
      <g class="marks">${marks}</g><g class="pieces">${tokens}</g><g class="heat">${heat}</g>`,
    pieces,
  }
}

export const toSvg = (r: Rendered) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.viewBox.map(f).join(' ')}" role="img" aria-label="Generated board"><g class="scenery">${r.scenery}</g><g class="live">${r.live}</g></svg>`
