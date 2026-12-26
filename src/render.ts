import { HEX_SIZE } from './engine/layout'
import { pips, rankSpots } from './engine/score'
import type { Board, Layout, Resource, Tile } from './engine/types'
import { BASE, fishIcon, fogArt, hexRng, landmarkArt, paintTile, PALETTE, resourceIcon, terrainDefs } from './art'

export { BASE }

/*
 * Board renderer, drawn to look like the printed cardboard pieces of a hex-tile board game on a table:
 * die-cut terrain tiles with a light printed edge, round cardboard number tokens, and a hexagonal
 * ocean frame with harbors. Each tile is a fine noise texture (baked once at startup on fast paths)
 * under the hand-painted landscape from ./art.
 */

interface Tex {
  freq: string // turbulence base frequency (x y)
  octaves: number
  scale: number // relief height
  elevation: number // light angle
  tint?: { freq: string; color: string; amount: number } // low-frequency color mottling
  snow?: boolean
}

// Gentle relief and bright light: the color stays vivid, the texture adds richness.
export type TexKey = Resource | 'sea' | 'sand'
export const TEX: Record<TexKey, Tex> = {
  forest: { freq: '0.12', octaves: 3, scale: 1.6, elevation: 62, tint: { freq: '0.03', color: '#1f6e33', amount: 0.45 } },
  pasture: { freq: '0.3 0.22', octaves: 3, scale: 0.9, elevation: 65, tint: { freq: '0.025', color: '#6dbb3e', amount: 0.45 } },
  fields: { freq: '0.02 0.3', octaves: 2, scale: 0.8, elevation: 66, tint: { freq: '0.03', color: '#e3a722', amount: 0.45 } },
  hills: { freq: '0.05 0.09', octaves: 4, scale: 1.4, elevation: 62, tint: { freq: '0.03', color: '#c94f27', amount: 0.4 } },
  mountains: { freq: '0.05', octaves: 4, scale: 1.8, elevation: 60, tint: { freq: '0.02', color: '#7f8b99', amount: 0.4 } },
  desert: { freq: '0.025 0.11', octaves: 3, scale: 0.9, elevation: 66, tint: { freq: '0.02', color: '#f6e6b8', amount: 0.5 } },
  sea: { freq: '0.02 0.07', octaves: 3, scale: 1.1, elevation: 68, tint: { freq: '0.008', color: '#1f6fae', amount: 0.5 } },
  sand: { freq: '0.25', octaves: 2, scale: 0.6, elevation: 68 },
  gold: { freq: '0.06 0.1', octaves: 4, scale: 1.3, elevation: 62, tint: { freq: '0.03', color: '#f6cf4a', amount: 0.45 } },
  lake: { freq: '0.25', octaves: 2, scale: 0.6, elevation: 68, tint: { freq: '0.02', color: '#8fd3f0', amount: 0.4 } },
}

export function textureFilter(id: string, t: Tex, seed: number, stitch = false): string {
  const tint = t.tint
    ? `<feTurbulence type="fractalNoise" baseFrequency="${t.tint.freq}" numOctaves="2" seed="${seed + 7}"${stitch ? ' stitchTiles="stitch"' : ''} result="m"/>
       <feColorMatrix in="m" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${t.tint.amount * 2.2} 0 0 0 ${-t.tint.amount * 0.7}" result="mask"/>
       <feFlood flood-color="${t.tint.color}"/>
       <feComposite in2="mask" operator="in" result="patch"/>
       <feComposite in="patch" in2="SourceGraphic" operator="atop" result="tinted"/>`
    : `<feOffset in="SourceGraphic" result="tinted"/>`
  const snow = t.snow
    ? `<feComponentTransfer in="h" result="peaks"><feFuncA type="discrete" tableValues="0 0 0 0 0 .25 .6 .85"/></feComponentTransfer>
       <feFlood flood-color="#f4f2ee"/><feComposite in2="peaks" operator="in" result="snowcap"/>
       <feComposite in="snowcap" in2="shaded" operator="atop" result="shaded2"/>`
    : `<feOffset in="shaded" result="shaded2"/>`
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="${t.freq}" numOctaves="${t.octaves}" seed="${seed}"${stitch ? ' stitchTiles="stitch"' : ''} result="noise"/>
    <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="h"/>
    ${tint}
    <feDiffuseLighting in="h" surfaceScale="${t.scale}" diffuseConstant="1.3" lighting-color="#fff" result="light">
      <feDistantLight azimuth="225" elevation="${t.elevation}"/>
    </feDiffuseLighting>
    <feBlend in="tinted" in2="light" mode="multiply" result="shaded"/>
    ${snow}
    <feComposite in="shaded2" in2="SourceAlpha" operator="in"/>
  </filter>`
}

/* ---- textures: pre-baked images when available (fast on phones), live SVG filters otherwise ---- */
export const TEX_SEED = (i: number) => 11 + i * 17
export const TEX_TILE = 256
let baked: Partial<Record<TexKey, string>> | null = null
export function setBakedTextures(t: Partial<Record<TexKey, string>>) { baked = t }

function texDefs(): string {
  if (baked) {
    return Object.entries(baked).map(([k, url]) =>
      `<pattern id="p-${k}" patternUnits="userSpaceOnUse" width="${TEX_TILE / 2}" height="${TEX_TILE / 2}"><image href="${url}" width="${TEX_TILE / 2}" height="${TEX_TILE / 2}"/></pattern>`).join('')
  }
  return Object.entries(TEX).map(([k, t], i) => textureFilter(`t-${k}`, t, TEX_SEED(i))).join('')
}

/** fill (and filter) attributes that paint a texture */
function tex(k: TexKey, base: string): string {
  return baked?.[k] ? `fill="url(#p-${k})"` : `fill="${base}" filter="url(#t-${k})"`
}

const defs = () => `
<defs>
  ${texDefs()}
  ${terrainDefs()}
  <radialGradient id="g-token" cx="40%" cy="32%" r="75%">
    <stop offset="0" stop-color="#fbf1d8"/><stop offset=".65" stop-color="#f0dfb6"/><stop offset="1" stop-color="#d9c08a"/>
  </radialGradient>
  <linearGradient id="g-bevel" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>
    <stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/>
  </linearGradient>
  <radialGradient id="g-deep" cx="50%" cy="50%" r="60%">
    <stop offset=".55" stop-color="#1d6fa8" stop-opacity="0"/><stop offset="1" stop-color="#0b3459" stop-opacity=".55"/>
  </radialGradient>
  <linearGradient id="g-rim" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#8a5a34"/><stop offset=".5" stop-color="#6a4123"/><stop offset="1" stop-color="#452814"/>
  </linearGradient>
  <linearGradient id="g-fog" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#b9c6d2"/><stop offset="1" stop-color="#7d8fa1"/>
  </linearGradient>
  <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="4"/><feOffset dx="2" dy="4"/>
    <feComponentTransfer><feFuncA type="linear" slope=".5"/></feComponentTransfer>
  </filter>
  <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="1.8" stdDeviation="1.4" flood-color="#000" flood-opacity=".5"/>
  </filter>
</defs>`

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

/** Cut a convex frame off at the left and right, so its sharp corners don't waste screen width. */
function trimSides(poly: Pt[], x0: number, x1: number): Pt[] {
  const cut = (ps: Pt[], keep: (p: Pt) => boolean, x: number) => ps.flatMap((p, i) => {
    const q = ps[(i + 1) % ps.length]
    const out = keep(p) ? [p] : []
    if (keep(p) !== keep(q)) out.push({ x, y: p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x) })
    return out
  })
  return cut(cut(poly, (p) => p.x >= x0, x0), (p) => p.x <= x1, x1)
}

/** Shortest distance from q to the outline of a polygon. */
const toOutline = (poly: Pt[], q: Pt) => Math.min(...poly.map((a, i) => {
  const b = poly[(i + 1) % poly.length], dx = b.x - a.x, dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y)
}))

/**
 * The shoreline: every outline of the land (islands and inland water), nudged outward by an
 * uneven few units and smoothed, as one path. Drawn as sand, and stroked wide for the shallows.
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
        const out = 4.5 + rnd() * 4.5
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
}

/** The same map turned a quarter turn clockwise. Ids, corners and neighbors all stay the same. */
function quarterTurn(l: Layout): Layout {
  const turn = <T extends Pt>(p: T): T => ({ ...p, x: l.height - p.y, y: p.x })
  return {
    ...l, width: l.height, height: l.width, hexes: l.hexes.map(turn),
    vertices: new Map([...l.vertices].map(([k, v]) => [k, turn(v)])),
  }
}

const PAD = 42 // width of the ocean band between the island's outermost corners and the frame
const BADGE = 17 // radius of a harbor badge

export function renderBoard(b: Board, ro: RenderOpts): string {
  const { tiles, harbors } = b
  const flat = !!ro.upright && b.layout.shape.startsWith('sea')
  const layout = flat ? quarterTurn(b.layout) : b.layout
  const verts = [...layout.vertices.values()]
  const islandMap = layout.shape.startsWith('sea')
  const reveal = b.options.revealFog
  const fogged = (t: Tile) => !!t.hidden && !reveal
  // what is drawn as a tile: land, plus anything still under fog
  const drawn = layout.hexes.filter((h) => tiles[h.id].resource !== 'sea' || fogged(tiles[h.id]))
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
  const clear = [...harborAt.map((p) => ({ ...p, r: BADGE + 7 })), ...fishAt.map((p) => ({ ...p, r: 30 }))]
  const vx = verts.map((p) => p.x)
  const left = Math.min(Math.min(...vx) - 22, ...clear.map((p) => p.x - p.r))
  const right = Math.max(Math.max(...vx) + 22, ...clear.map((p) => p.x + p.r))
  const box = [...verts, ...clear.flatMap((p) => [{ x: p.x - p.r + 16, y: p.y - p.r + 16 }, { x: p.x + p.r - 16, y: p.y + p.r - 16 }])]
  const frame = (grow: number) => (islandMap ? frameRect(box, 16 + grow) : trimSides(frameHex(verts, PAD + grow), left - grow, right + grow))
  const sea = frame(0)
  const rim = frame(9)
  const xs = rim.map((p) => p.x), ys = rim.map((p) => p.y)
  const bx = Math.min(...xs) - 4, by = Math.min(...ys) - 4
  const bw = Math.max(...xs) + 4 - bx, bh = Math.max(...ys) + 4 - by

  const rnd = hexRng(layout.hexes.length * 977)
  // fog gets no beach, so it never hints at what lies under it
  const coast = coastPath(layout, new Set(drawn.filter((h) => !fogged(tiles[h.id])).map((h) => h.id)), rnd)
  // soft-edged shallows: the same shoreline stroked from wide and faint to narrow and bright
  const steps = 22
  const shallows = Array.from({ length: steps }, (_, k) => {
    const t = k / (steps - 1) // 0 far out, 1 at the beach
    return `<path d="${coast}" stroke="hsl(${(200 - 22 * t).toFixed(0)} ${(68 - 6 * t).toFixed(0)}% ${(55 + 19 * t).toFixed(0)}%)" stroke-width="${f(92 - 72 * t)}" stroke-opacity="${(0.045 + 0.09 * t).toFixed(2)}"/>`
  }).join('')
  let ocean = `<polygon points="${P(rim)}" fill="url(#g-rim)" stroke="#2c180a" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="${P(frame(6.5))}" fill="none" stroke="#d6a56c" stroke-opacity=".35" stroke-width="1.4" stroke-linejoin="round"/>
    <clipPath id="c-sea"><polygon points="${P(sea)}"/></clipPath>
    <polygon points="${P(sea)}" ${tex('sea', '#2f86c4')}/>
    <polygon points="${P(sea)}" fill="url(#g-deep)"/>
    <g clip-path="url(#c-sea)" fill="none" stroke-linejoin="round">${shallows}
      <path d="${coast}" stroke="#fff" stroke-width="15" stroke-opacity=".55" stroke-dasharray="26 9 40 6 14 11"/>
      <path d="${coast}" stroke="#8fe0de" stroke-width="12.4"/>
      <path d="${coast}" stroke="#fff" stroke-width="4.4" stroke-opacity=".9"/>
      <path d="${coast}" fill="#f0dba4" fill-rule="evenodd" stroke="#d9b978" stroke-width="1"/>
      <polygon points="${P(sea)}" stroke="#04203a" stroke-opacity=".28" stroke-width="9"/>
    </g>
    <polygon points="${P(sea)}" fill="none" stroke="#e7be72" stroke-width="1.6" stroke-linejoin="round"/>`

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
    sights += `<use href="#ship" transform="translate(${f(c.x)} ${f(c.y + 14 * sc)}) scale(${((k ? -1 : 1) * sc).toFixed(2)} ${sc.toFixed(2)})"/>`
  }
  let waves = ''
  for (let y = by + 12; y < by + bh; y += 24) for (let x = bx + 12; x < bx + bw; x += 40) {
    const q = { x: x + (rnd() - 0.5) * 26, y: y + (rnd() - 0.5) * 12 }
    const k = 0.7 + rnd() * 0.5
    if (!inPoly(sea, q) || toOutline(sea, q) < 12 || spots.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < p.r + 8)) continue
    if (drawn.some((h) => Math.hypot(h.x - q.x, h.y - q.y) < HEX_SIZE * 1.42)) continue
    waves += `<use href="#wave" transform="translate(${f(q.x)} ${f(q.y)}) scale(${k.toFixed(2)})"/><use href="#wave" transform="translate(${f(q.x + 7)} ${f(q.y + 4)}) scale(${(k * 0.6).toFixed(2)})"/>`
  }
  ocean += `<g stroke="#e6f5ff" stroke-width="1.1" stroke-opacity=".42">${waves}</g>`

  // ---- terrain tiles ----
  let i = -1 // animation order counts only tiles that are drawn
  layout.hexes.forEach((h) => {
    const t = tiles[h.id]
    if (t.resource !== 'sea' || fogged(t)) i++
    const pts = hexPoints(h.x, h.y, HEX_SIZE - 1.4, flat)
    const edge = hexPoints(h.x, h.y, HEX_SIZE - 3.2, flat)
    if (fogged(t)) {
      land += `<g class="tile" style="animation-delay:${i * 12}ms">
        <clipPath id="c${h.id}"><polygon points="${pts}"/></clipPath>
        <polygon points="${pts}" fill="url(#g-fog)"/>
        <g clip-path="url(#c${h.id})">${fogArt(h.x, h.y, hexRng(h.id * 53 + 7))}</g>
        <polygon points="${edge}" fill="none" stroke="#e8eef3" stroke-width="1.6" stroke-opacity=".6" stroke-linejoin="round"/>
      </g>`
      return
    }
    if (t.resource === 'sea') {
      if (islandMap) grid += `<polygon points="${pts}"${t.hidden ? ' stroke-dasharray="5 4" stroke-opacity=".55"' : ''}/>`
      return
    }
    if (t.hidden) grid += `<polygon points="${pts}" stroke-dasharray="5 4" stroke-opacity=".55"/>`
    land += `<g class="tile" style="animation-delay:${i * 18}ms">
      <clipPath id="c${h.id}"><polygon points="${pts}"/></clipPath>
      <polygon points="${pts}" ${tex(t.resource, BASE[t.resource])}/>
      <polygon points="${pts}" fill="url(#pg-${t.resource})" opacity=".5"/>
      <g clip-path="url(#c${h.id})">${paintTile(t.resource, h.x, h.y, h.id * 131 + tiles.length * 31)}</g>
      <polygon points="${pts}" fill="url(#g-bevel)"/>
      <polygon points="${edge}" fill="none" stroke="#f4e9cc" stroke-width="2.4" stroke-linejoin="round" stroke-opacity=".95"/>
      <polygon points="${pts}" fill="none" stroke="${PALETTE[t.resource][2]}" stroke-width="1" stroke-linejoin="round"/>
    </g>`
    if (t.resource === 'lake') {
      tokens += `<g class="token" style="animation-delay:${240 + i * 18}ms">
        <rect x="${f(h.x - 22)}" y="${f(h.y + 18)}" width="44" height="15" rx="7.5" fill="url(#g-token)" stroke="#a88b55" stroke-width="1" filter="url(#shadow)"/>
        <text x="${h.x}" y="${f(h.y + 29)}" text-anchor="middle" font-size="10" font-weight="700" fill="#1d1a16" class="num">2 3 11 12</text></g>`
    }
    if (t.number != null) {
      const hot = t.number === 6 || t.number === 8
      const ink = hot ? '#b3201c' : '#1d1a16'
      const p = pips(t.number)
      let dots = ''
      for (let k = 0; k < p; k++) dots += `<circle cx="${f(h.x + (k - (p - 1) / 2) * 4.2)}" cy="${f(h.y + 12.2)}" r="1.55" fill="${ink}"/>`
      tokens += `<g class="token" style="animation-delay:${240 + i * 18}ms">
        <circle cx="${h.x}" cy="${h.y}" r="19.5" fill="url(#g-token)" stroke="#a88b55" stroke-width="1" filter="url(#shadow)"/>
        <circle cx="${h.x}" cy="${h.y}" r="17" fill="none" stroke="#c9ad73" stroke-width=".6"/>
        <text x="${h.x}" y="${f(h.y + 5.6)}" text-anchor="middle" font-size="${hot ? 20 : 18}" font-weight="700" fill="${ink}" class="num">${t.number}</text>${dots}</g>`
    }
  })

  // ---- landmarks and rivers ----
  for (const l of b.landmarks) {
    const h = layout.hexes[l.hex]
    if (!fogged(tiles[l.hex])) marks += landmarkArt(l.kind, h.x, h.y)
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
      <ellipse cx="${f(px)}" cy="${f(py)}" rx="25" ry="14" fill="#1f77b4" fill-opacity=".72" stroke="#fff" stroke-opacity=".9" stroke-dasharray="3 3"/>
      ${fishIcon(px - 9, py - 1, 0.62)}
      <circle cx="${f(px + 9)}" cy="${f(py)}" r="9" fill="url(#g-token)" stroke="#a88b55" stroke-width=".8" filter="url(#shadow)"/>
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
      ports += `<polygon points="${f(v.x + nx)},${f(v.y + ny)} ${f(v.x + ux * end + nx)},${f(v.y + uy * end + ny)} ${f(v.x + ux * end - nx)},${f(v.y + uy * end - ny)} ${f(v.x - nx)},${f(v.y - ny)}" fill="#8a6640" stroke="#3e2b17" stroke-width=".7"/>`
      for (let s = 3; s < end; s += 3.4) {
        const qx = v.x + ux * s, qy = v.y + uy * s
        ports += `<line x1="${f(qx - nx)}" y1="${f(qy - ny)}" x2="${f(qx + nx)}" y2="${f(qy + ny)}" stroke="#3e2b17" stroke-opacity=".5" stroke-width=".5"/>`
      }
    }
    const ring = hb.kind === 'any' ? '#7a5230' : PALETTE[hb.kind][1]
    const label = hb.kind === 'any'
      ? `<text x="0" y="4.4" text-anchor="middle" font-size="13" font-weight="800" fill="#2c1d0e" class="ui">3:1</text>`
      : `${resourceIcon(hb.kind, 0, -4.8, 9.4)}<text x="0" y="10.6" text-anchor="middle" font-size="9" font-weight="800" fill="#2c1d0e" class="ui">2:1</text>`
    ports += `<g class="harbor" transform="translate(${f(px)} ${f(py)})">
      <circle r="${BADGE}" fill="${ring}" stroke="#2f1d0d" stroke-width=".8" filter="url(#shadow)"/>
      <circle r="${BADGE - 3}" fill="#fbf3df" stroke="#2f1d0d" stroke-opacity=".35" stroke-width=".6"/>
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

  const vb = `${f(bx)} ${f(by)} ${f(bw)} ${f(bh)}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Generated board">
    <style>.num{font-family:Georgia,'Times New Roman',serif;font-variant-numeric:lining-nums}.ui{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}</style>
    ${defs()}${ocean}
    <g fill="none" stroke="#d8f0ff" stroke-opacity=".2" stroke-width="1">${grid}</g>
    ${sights}<g>${ports}</g>
    <g filter="url(#landShadow)">${drawn.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE, flat)}"/>`).join('')}</g>
    <g fill="#5b4326">${drawn.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE + 0.6, flat)}"/>`).join('')}</g>
    <g>${land}</g><g>${marks}</g><g>${tokens}</g><g class="heat">${heat}</g>
  </svg>`
}
