import { HEX_SIZE } from './engine/layout'
import { pips, rankSpots } from './engine/score'
import type { Board, HarborKind, Resource } from './engine/types'
import { BASE, emblem, hexRng, paintTile, terrainDefs } from './art'
import type { ArtSlot, CustomArt } from './customArt'

export { BASE }

/*
 * Board renderer. Each tile is a fine noise texture (baked once at startup on fast paths) under the
 * hand-painted landscape from ./art, or the player's own image when they've loaded one.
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

const defs = (art: CustomArt) => `
<defs>
  ${texDefs()}
  ${terrainDefs()}
  <radialGradient id="g-token" cx="42%" cy="34%" r="72%">
    <stop offset="0" stop-color="#fdf9ef"/><stop offset=".7" stop-color="#f1e8d3"/><stop offset="1" stop-color="#d8c8a2"/>
  </radialGradient>
  <filter id="bevel" x="-5%" y="-5%" width="110%" height="110%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="b"/>
    <feSpecularLighting in="b" surfaceScale="3" specularConstant=".55" specularExponent="18" lighting-color="#fff6e0" result="spec">
      <feDistantLight azimuth="225" elevation="40"/>
    </feSpecularLighting>
    <feComposite in="spec" in2="SourceAlpha" operator="in"/>
  </filter>
  <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feOffset dx="3" dy="5"/>
    <feComponentTransfer><feFuncA type="linear" slope=".55"/></feComponentTransfer>
  </filter>
  <filter id="shallows" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <radialGradient id="g-deep" cx="50%" cy="50%" r="50%">
    <stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0b3a66" stop-opacity=".55"/>
  </radialGradient>
  <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="#000" flood-opacity=".45"/>
  </filter>
  <filter id="inner" x="-5%" y="-5%" width="110%" height="110%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/>
    <feComposite in="SourceAlpha" in2="b" operator="arithmetic" k2="1" k3="-1" result="edge"/>
    <feFlood flood-color="#000" flood-opacity=".22"/><feComposite in2="edge" operator="in"/>
  </filter>
  ${(Object.entries(art) as [ArtSlot, string][]).filter(([k]) => k !== 'sea').map(([k, url]) =>
    `<image id="ci-${k}" href="${url}" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>`).join('')}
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
const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

/** Convex hull, counter-clockwise in screen space (monotone chain). */
function convexHull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const lower: Pt[] = [], upper: Pt[] = []
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0.01) lower.pop(); lower.push(q) }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0.01) upper.pop(); upper.push(q) }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

/** Push every edge of a convex polygon outward by d. */
function grow(poly: Pt[], d: number): Pt[] {
  const c = poly.reduce((s, p) => ({ x: s.x + p.x / poly.length, y: s.y + p.y / poly.length }), { x: 0, y: 0 })
  const normal = (a: Pt, b: Pt) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    let n = { x: (b.y - a.y) / l, y: -(b.x - a.x) / l }
    if (n.x * ((a.x + b.x) / 2 - c.x) + n.y * ((a.y + b.y) / 2 - c.y) < 0) n = { x: -n.x, y: -n.y }
    return n
  }
  return poly.map((p, i) => {
    const n1 = normal(poly[(i - 1 + poly.length) % poly.length], p)
    const n2 = normal(p, poly[(i + 1) % poly.length])
    const k = d / (1 + n1.x * n2.x + n1.y * n2.y)
    return { x: p.x + (n1.x + n2.x) * k, y: p.y + (n1.y + n2.y) * k }
  })
}

const inConvex = (poly: Pt[], q: Pt) => {
  let sign = 0
  for (let i = 0; i < poly.length; i++) {
    const s = Math.sign(cross(poly[i], poly[(i + 1) % poly.length], q))
    if (s === 0) continue
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

const P = (poly: Pt[]) => poly.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')

export interface RenderOpts {
  heatmap: boolean
  facedown: boolean
  art?: CustomArt
  /** larger number tokens, easier to read on a phone */
  bigNumbers?: boolean
}

const FRAME = 56 // width of the sea band between the island and the wooden frame

export function renderBoard(b: Board, ro: RenderOpts): string {
  const { layout, tiles, harbors } = b
  const art = ro.art ?? {}
  const cx = layout.width / 2
  const cy = layout.height / 2
  let land = '', tokens = '', ports = '', heat = ''
  // Tokens are drawn at standard size around (0,0), then scaled up when large numbers are on.
  const tk = ro.bigNumbers ? 1.32 : 1

  // ---- the sea frame: a band of ocean inside a wooden rim, like the printed frame pieces ----
  const hull = convexHull([...layout.vertices.values()])
  const seaPoly = grow(hull, FRAME + 4)
  const rimOuter = grow(hull, FRAME + 7)
  const xs = rimOuter.map((p) => p.x), ys = rimOuter.map((p) => p.y)
  const bx = Math.min(...xs) - 2, by = Math.min(...ys) - 2
  const bw = Math.max(...xs) + 2 - bx, bh = Math.max(...ys) + 2 - by
  const coastal = layout.hexes.filter((h) => h.coastal)

  let sea = `<clipPath id="seaClip"><polygon points="${P(seaPoly)}"/></clipPath>`
  if (art.sea) {
    sea += `<image href="${art.sea}" x="${f(bx)}" y="${f(by)}" width="${f(bw)}" height="${f(bh)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#seaClip)"/>`
  } else {
    sea += `<polygon points="${P(seaPoly)}" ${tex('sea', '#2f8fd0')}/>
      <g clip-path="url(#seaClip)">
        <rect x="${f(bx)}" y="${f(by)}" width="${f(bw)}" height="${f(bh)}" fill="url(#g-deep)"/>
        <g fill="#56d0d6" fill-opacity=".6" filter="url(#shallows)">${coastal.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.32)}"/>`).join('')}</g>
      </g>`
    // painted wave crests scattered over open water
    const rnd = hexRng(layout.hexes.length * 977)
    let w1 = '', w2 = ''
    for (let y = by + 8; y < by + bh; y += 17) for (let x = bx + 8; x < bx + bw; x += 26) {
      const q = { x: x + (rnd() - 0.5) * 16, y: y + (rnd() - 0.5) * 8 }
      if (!inConvex(grow(hull, FRAME - 6), q) || inConvex(grow(hull, 14), q)) continue
      const s = (0.7 + rnd() * 0.6).toFixed(2)
      const u = `<use href="#wave" transform="translate(${f(q.x)} ${f(q.y)}) scale(${s})"/>`
      if (rnd() < 0.5) w1 += u; else w2 += u
    }
    sea += `<g stroke="#eaf7ff" stroke-width="1.2" stroke-opacity=".6">${w1}</g><g stroke="#0d4f86" stroke-width="1.1" stroke-opacity=".35">${w2}</g>`
  }
  const rim = `<g fill="none" stroke-linejoin="round">
      <polygon points="${P(grow(hull, FRAME + 3.5))}" stroke="#2c1a0c" stroke-width="9"/>
      <polygon points="${P(grow(hull, FRAME + 3.5))}" stroke="#875a31" stroke-width="6.4"/>
      <polygon points="${P(grow(hull, FRAME + 2))}" stroke="#a97445" stroke-width="1.4" stroke-opacity=".9"/>
      <polygon points="${P(grow(hull, FRAME + 5))}" stroke="#5c3a1c" stroke-width=".9"/>
      <polygon points="${P(grow(hull, FRAME + 0.6))}" stroke="#e0b27a" stroke-width=".7" stroke-opacity=".8"/>
    </g>`
  const sand = `<g ${tex('sand', '#f1dca2')}>${coastal.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.09)}"/>`).join('')}</g>`
  const surf = `<g fill="none" stroke="#e9f1f2" stroke-opacity=".4" stroke-width="2.5">${coastal
    .map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.15)}"/>`).join('')}</g>`

  layout.hexes.forEach((h, i) => {
    const t = tiles[h.id]
    const pts = hexPoints(h.x, h.y, HEX_SIZE - 0.5)
    const face = art[t.resource]
      ? `<g clip-path="url(#c${h.id})"><use href="#ci-${t.resource}" x="${f(h.x - 50)}" y="${f(h.y - 50)}"/></g>`
      : `<polygon points="${pts}" ${tex(t.resource, BASE[t.resource])}/>
        <polygon points="${pts}" fill="url(#pg-${t.resource})" opacity=".55"/>
        <g clip-path="url(#c${h.id})">${paintTile(t.resource, h.x, h.y, h.id * 131 + tiles.length * 31)}</g>`
    land += `<g class="tile" style="animation-delay:${i * 22}ms">
      <clipPath id="c${h.id}"><polygon points="${pts}"/></clipPath>
      ${face}
      <polygon points="${pts}" fill="#000" filter="url(#inner)"/>
      <polygon points="${pts}" fill="#000" filter="url(#bevel)" style="mix-blend-mode:screen" opacity=".9"/>
      <polygon points="${pts}" fill="none" stroke="#f3ead2" stroke-opacity=".9" stroke-width="1.6" stroke-linejoin="round"/>
      <g class="back"><polygon points="${pts}" fill="#2a2f36" stroke="#efe6cf" stroke-opacity=".6" stroke-width="1.6"/>
        <polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 0.72)}" fill="none" stroke="#c8a96a" stroke-opacity=".5" stroke-width="1"/>
        <circle cx="${h.x}" cy="${h.y}" r="3" fill="#c8a96a" fill-opacity=".6"/></g>
    </g>`
    if (t.number != null) {
      const hot = t.number === 6 || t.number === 8
      const ink = hot ? '#a11d1d' : '#1f1d1a'
      const p = pips(t.number)
      let dots = ''
      for (let k = 0; k < p; k++) dots += `<circle cx="${f((k - (p - 1) / 2) * 3.8)}" cy="10.5" r="1.3" fill="${ink}"/>`
      tokens += `<g transform="translate(${f(h.x)} ${f(h.y)})${tk !== 1 ? ` scale(${tk})` : ''}"><g class="token" style="animation-delay:${300 + i * 22}ms">
        <circle cy="1.8" r="17" fill="#9c875c" filter="url(#shadow)"/>
        <circle r="17" fill="url(#g-token)" stroke="#a8936a" stroke-width=".6"/>
        <circle r="14.8" fill="none" stroke="#bda97f" stroke-width=".7"/>
        <path d="M-12 -8a14.5 14.5 0 0 1 20-4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.1" stroke-linecap="round"/>
        <text y="${tk !== 1 ? 5 : 4.6}" text-anchor="middle" font-size="${hot ? 18.5 : 16}" font-weight="700" fill="${ink}" class="num">${t.number}</text>${dots}</g></g>`
    }
  })

  for (const hb of harbors) {
    const a = layout.vertices.get(hb.edge.a)!
    const c = layout.vertices.get(hb.edge.b)!
    const mx = (a.x + c.x) / 2
    const my = (a.y + c.y) / 2
    const d = Math.hypot(mx - cx, my - cy)
    const ox = (mx - cx) / d, oy = (my - cy) / d
    // the ship's picture spans about y-25..y+12 around its anchor, so center that box 34 units offshore
    const px = mx + ox * 34
    const py = my + oy * 34 + 6.5
    for (const v of [a, c]) {
      // weathered timber jetty out to the moored ship
      const len = Math.hypot(px - v.x, py + 2 - v.y)
      const ux = (px - v.x) / len, uy = (py + 2 - v.y) / len
      const nx = -uy * 2.6, ny = ux * 2.6
      const end = len - 13
      if (end <= 4) continue
      ports += `<polygon points="${f(v.x + nx)},${f(v.y + ny)} ${f(v.x + ux * end + nx)},${f(v.y + uy * end + ny)} ${f(v.x + ux * end - nx)},${f(v.y + uy * end - ny)} ${f(v.x - nx)},${f(v.y - ny)}" fill="#7a5c3b" stroke="#3e2f1f" stroke-width=".6"/>`
      for (let s = 4; s < end; s += 3.2) {
        const qx = v.x + ux * s, qy = v.y + uy * s
        ports += `<line x1="${f(qx - nx)}" y1="${f(qy - ny)}" x2="${f(qx + nx)}" y2="${f(qy + ny)}" stroke="#3e2f1f" stroke-opacity=".55" stroke-width=".5"/>`
      }
    }
    const flip = ox < -0.05 ? -1 : 1
    const vessel = art.harbor
      ? `<use href="#ci-harbor" transform="translate(-15 -27) scale(.3)"/>${emblem(hb.kind, 12, -24, 5)}`
      : `<g transform="scale(${flip * 0.85} .85)"><use href="#ship"/></g>${emblem(hb.kind, 0, -17.8, 7)}`
    ports += `<g class="harbor" transform="translate(${f(px)} ${f(py)})">
      <g filter="url(#shadow)">${vessel}</g>
      <rect x="-11" y="3" width="22" height="9.5" rx="2.6" fill="#f6efdc" stroke="#6b4a2a" stroke-width=".7"/>
      <text x="0" y="10.6" text-anchor="middle" font-size="7.6" font-weight="700" letter-spacing=".4" fill="#3b2614" class="ui">${RATIO[hb.kind]}</text>
    </g>`
  }

  if (ro.heatmap) {
    const all = rankSpots(layout, tiles)
    const max = all[0]?.pips ?? 1
    const spots = all.filter((s) => s.pips >= Math.max(6, max - 4))
    spots.forEach((s, rank) => {
      const t = s.pips / max
      heat += `<circle cx="${s.x}" cy="${s.y}" r="${(4 + t * 6).toFixed(1)}" fill="hsl(${40 - t * 40} 90% ${58 - t * 10}%)" fill-opacity="${(0.45 + t * 0.5).toFixed(2)}" stroke="#111" stroke-width=".8"/>`
      if (rank < 5) heat += `<text x="${s.x}" y="${s.y + 3.2}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#111" class="ui">${s.pips}</text>`
    })
  }

  const vb = `${f(bx)} ${f(by)} ${f(bw)} ${f(bh)}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Generated board" class="${ro.facedown ? 'facedown' : ''}">
    <style>.num{font-family:'Cormorant Garamond',Georgia,serif;font-feature-settings:'lnum' 1;font-variant-numeric:lining-nums}.ui{font-family:Inter,system-ui,sans-serif}</style>
    ${defs(art)}${sea}${rim}${surf}${sand}<g>${ports}</g>
    <g filter="url(#landShadow)">${layout.hexes.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE)}"/>`).join('')}</g><g>${land}</g><g>${tokens}</g><g class="heat">${heat}</g>
  </svg>`
}
