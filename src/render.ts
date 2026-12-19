import { HEX_SIZE } from './engine/layout'
import { pips, rankSpots } from './engine/score'
import type { Board, HarborKind, Resource } from './engine/types'
import { BASE, hexRng, paintTile, PALETTE, resourceIcon, terrainDefs } from './art'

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
    <stop offset="0" stop-color="#2b5f8c"/><stop offset="1" stop-color="#173a5c"/>
  </linearGradient>
  <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="4"/><feOffset dx="2" dy="4"/>
    <feComponentTransfer><feFuncA type="linear" slope=".5"/></feComponentTransfer>
  </filter>
  <filter id="printed" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <!-- soften the colors a touch and warm them, like ink printed on cardboard -->
    <feColorMatrix type="saturate" values=".8"/>
    <feComponentTransfer><feFuncR type="linear" slope="1.02" intercept=".02"/><feFuncG type="linear" slope="1" intercept=".01"/><feFuncB type="linear" slope=".94"/></feComponentTransfer>
  </filter>
  <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="1.8" stdDeviation="1.4" flood-color="#000" flood-opacity=".5"/>
  </filter>
</defs>`

const f = (n: number) => n.toFixed(1)

const hexPoints = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90)
    return `${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`
  }).join(' ')

const RATIO: Record<HarborKind, string> = {
  any: '3:1', forest: '2:1', pasture: '2:1', fields: '2:1', hills: '2:1', mountains: '2:1',
}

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

const inPoly = (poly: Pt[], q: Pt) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

const P = (poly: Pt[]) => poly.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')

export interface RenderOpts { spots: boolean }

const PAD = 44 // width of the ocean band between the island's outermost corners and the frame

export function renderBoard(b: Board, ro: RenderOpts): string {
  const { layout, tiles, harbors } = b
  const verts = [...layout.vertices.values()]
  let land = '', tokens = '', ports = '', heat = ''

  // ---- the ocean frame ----
  const sea = frameHex(verts, PAD)
  const rim = frameHex(verts, PAD + 7)
  const xs = rim.map((p) => p.x), ys = rim.map((p) => p.y)
  const bx = Math.min(...xs) - 3, by = Math.min(...ys) - 3
  const bw = Math.max(...xs) + 3 - bx, bh = Math.max(...ys) + 3 - by

  let ocean = `<polygon points="${P(rim)}" fill="url(#g-rim)" stroke="#0d2338" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="${P(sea)}" ${tex('sea', '#2f86c4')}/>
    <polygon points="${P(sea)}" fill="url(#g-deep)"/>
    <polygon points="${P(sea)}" fill="none" stroke="#9fd3f2" stroke-opacity=".55" stroke-width="1.2" stroke-linejoin="round"/>`
  // little painted wave marks over open water, kept clear of the coast
  const rnd = hexRng(layout.hexes.length * 977)
  const nearLand = (q: Pt) => layout.hexes.some((h) => Math.hypot(h.x - q.x, h.y - q.y) < HEX_SIZE * 1.22)
  const inSea = frameHex(verts, PAD - 7)
  let waves = ''
  for (let y = by + 10; y < by + bh; y += 19) for (let x = bx + 10; x < bx + bw; x += 30) {
    const q = { x: x + (rnd() - 0.5) * 18, y: y + (rnd() - 0.5) * 8 }
    if (!inPoly(inSea, q) || nearLand(q)) continue
    waves += `<use href="#wave" transform="translate(${f(q.x)} ${f(q.y)}) scale(${(0.7 + rnd() * 0.5).toFixed(2)})"/>`
  }
  ocean += `<g stroke="#e6f5ff" stroke-width="1.1" stroke-opacity=".5">${waves}</g>`

  // ---- terrain tiles ----
  layout.hexes.forEach((h, i) => {
    const t = tiles[h.id]
    const pts = hexPoints(h.x, h.y, HEX_SIZE - 1.4)
    const edge = hexPoints(h.x, h.y, HEX_SIZE - 3.2)
    land += `<g class="tile" style="animation-delay:${i * 18}ms">
      <clipPath id="c${h.id}"><polygon points="${pts}"/></clipPath>
      <polygon points="${pts}" ${tex(t.resource, BASE[t.resource])}/>
      <polygon points="${pts}" fill="url(#pg-${t.resource})" opacity=".5"/>
      <g clip-path="url(#c${h.id})">${paintTile(t.resource, h.x, h.y, h.id * 131 + tiles.length * 31)}</g>
      <polygon points="${pts}" fill="url(#g-bevel)"/>
      <polygon points="${edge}" fill="none" stroke="#f4e9cc" stroke-width="2.4" stroke-linejoin="round" stroke-opacity=".95"/>
      <polygon points="${pts}" fill="none" stroke="${PALETTE[t.resource][2]}" stroke-width="1" stroke-linejoin="round"/>
    </g>`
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

  // ---- harbors: a moored ship with a trade badge, and two jetties to the settlement spots ----
  for (const hb of harbors) {
    const a = layout.vertices.get(hb.edge.a)!
    const c = layout.vertices.get(hb.edge.b)!
    const hex = layout.hexes[hb.edge.hex]
    const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2
    const d = Math.hypot(mx - hex.x, my - hex.y)
    const ox = (mx - hex.x) / d, oy = (my - hex.y) / d // outward, square to the coast edge
    const px = mx + ox * 29, py = my + oy * 29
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
    const ring = hb.kind === 'any' ? '#6b4a2a' : PALETTE[hb.kind][1]
    const icon = hb.kind === 'any'
      ? `<text x="0" y="-1.4" text-anchor="middle" font-size="11" font-weight="700" fill="#5a3a1e" class="num">?</text>`
      : resourceIcon(hb.kind, 0, -5.2, 7)
    ports += `<g class="harbor" transform="translate(${f(px)} ${f(py)})">
      <circle r="15" fill="#f7eedb" stroke="${ring}" stroke-width="3" filter="url(#shadow)"/>
      ${icon}
      <text x="0" y="10" text-anchor="middle" font-size="8.6" font-weight="800" fill="#2c1d0e" class="ui">${RATIO[hb.kind]}</text>
    </g>`
  }

  // ---- best settlement spots ----
  if (ro.spots) {
    const all = rankSpots(layout, tiles)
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
    ${defs()}${ocean}<g>${ports}</g>
    <g filter="url(#landShadow)">${layout.hexes.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE)}"/>`).join('')}</g>
    <g fill="#5b4326">${layout.hexes.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE + 0.6)}"/>`).join('')}</g>
    <g filter="url(#printed)">${land}</g><g>${tokens}</g><g class="heat">${heat}</g>
  </svg>`
}
