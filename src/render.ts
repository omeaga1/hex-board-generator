import { HEX_SIZE } from './engine/layout'
import { pips, rankSpots } from './engine/score'
import type { Board, HarborKind, Resource } from './engine/types'

/*
 * Original, procedurally generated terrain: every texture is SVG noise + lighting,
 * so each tile looks like a patch of aerial landscape and no two tiles are identical.
 * Colors follow the familiar table conventions so the screen matches the physical pieces.
 */

export const BASE: Record<Resource, string> = {
  forest: '#2f8f45',
  pasture: '#93d35a',
  fields: '#f3c23c',
  hills: '#e2683b',
  mountains: '#9aa6b4',
  desert: '#efd9a0',
}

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

/* ---------- detailed illustrations (original), shaded with gradients ---------- */
const ART_DEFS = `
  <radialGradient id="a-crown" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#6fd46a"/><stop offset=".55" stop-color="#2f9a45"/><stop offset="1" stop-color="#176b2f"/></radialGradient>
  <radialGradient id="a-crown2" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#58c25e"/><stop offset=".55" stop-color="#23803a"/><stop offset="1" stop-color="#0f5525"/></radialGradient>
  <linearGradient id="a-pine" x1="0" x2="1"><stop offset="0" stop-color="#3fae55"/><stop offset=".5" stop-color="#23853b"/><stop offset=".5" stop-color="#196a2e"/><stop offset="1" stop-color="#145a27"/></linearGradient>
  <radialGradient id="a-wool" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f1eee6"/><stop offset="1" stop-color="#cfc9bb"/></radialGradient>
  <linearGradient id="a-wheat" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".6" stop-color="#f0b92e"/><stop offset="1" stop-color="#c98a14"/></linearGradient>
  <linearGradient id="a-brick" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f29066"/><stop offset="1" stop-color="#b5431f"/></linearGradient>
  <linearGradient id="a-clay" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c85a31"/><stop offset="1" stop-color="#8e3418"/></linearGradient>
  <linearGradient id="a-rockL" x1="0" x2="1"><stop offset="0" stop-color="#d4dbe3"/><stop offset="1" stop-color="#a6b0bc"/></linearGradient>
  <linearGradient id="a-rockD" x1="0" x2="1"><stop offset="0" stop-color="#7a8593"/><stop offset="1" stop-color="#5d6773"/></linearGradient>
  <linearGradient id="a-dune" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fbeac0"/><stop offset="1" stop-color="#e2c27c"/></linearGradient>

  <symbol id="d-tree" viewBox="-10 -14 20 24" overflow="visible">
    <ellipse cx="2.5" cy="8" rx="7" ry="2.4" fill="#000" opacity=".22"/>
    <rect x="-1.1" y="2" width="2.2" height="6" rx=".8" fill="#6b4423"/>
    <circle cx="0" cy="-3" r="7" fill="url(#a-crown)"/>
    <circle cx="-3.2" cy="-1" r="4.2" fill="url(#a-crown2)" opacity=".9"/>
    <circle cx="-2" cy="-6" r="2" fill="#9be38f" opacity=".45"/>
  </symbol>
  <symbol id="d-pine" viewBox="-8 -16 16 26" overflow="visible">
    <ellipse cx="2.5" cy="8.5" rx="6" ry="2" fill="#000" opacity=".22"/>
    <rect x="-1" y="4" width="2" height="5" fill="#5c3a1c"/>
    <path d="M0-15 6.5-3H3.5L8 5H-8L-3.5-3H-6.5Z" fill="url(#a-pine)"/>
  </symbol>
  <symbol id="d-sheep" viewBox="-10 -8 20 16" overflow="visible">
    <ellipse cx="1" cy="6.2" rx="8" ry="2" fill="#000" opacity=".2"/>
    <path d="M-5 3v3.5M-2 3.5v3.3M2.5 3.5v3.3M5 3v3.5" stroke="#3a332c" stroke-width="1.3" stroke-linecap="round"/>
    <g fill="url(#a-wool)"><circle cx="-4.5" cy="-.5" r="3.6"/><circle cx="-1" cy="-2" r="3.8"/><circle cx="2.8" cy="-1" r="3.6"/><circle cx="-2.5" cy="1.8" r="3.4"/><circle cx="1.8" cy="1.8" r="3.4"/></g>
    <ellipse cx="7" cy="-.8" rx="2.6" ry="2.1" fill="#3a332c"/><ellipse cx="6.4" cy="-2.6" rx="1" ry=".6" fill="#3a332c"/>
  </symbol>
  <symbol id="d-sheaf" viewBox="-7 -12 14 22" overflow="visible">
    <ellipse cx="1.5" cy="8.5" rx="5.5" ry="1.8" fill="#000" opacity=".2"/>
    <path d="M-4 8 0-4 4 8M-2 8 0-4 2 8M0 8V-4" stroke="#b98219" stroke-width=".9" fill="none"/>
    <path d="M-4.5 1.2h9" stroke="#8a5d0f" stroke-width="1.4"/>
    <g fill="url(#a-wheat)">${[-11, -8, -5].map((y) => `<ellipse cx="-1.8" cy="${y}" rx="1.5" ry="2.6" transform="rotate(-28 -1.8 ${y})"/><ellipse cx="1.8" cy="${y}" rx="1.5" ry="2.6" transform="rotate(28 1.8 ${y})"/>`).join('')}<ellipse cx="0" cy="-12.8" rx="1.3" ry="2.4"/></g>
  </symbol>
  <symbol id="d-bricks" viewBox="-10 -8 20 16" overflow="visible">
    <ellipse cx="1.5" cy="6.5" rx="9" ry="2" fill="#000" opacity=".22"/>
    <g fill="url(#a-brick)" stroke="#7d2c12" stroke-width=".5">
      <rect x="-8" y="1.5" width="5.2" height="3.2" rx=".4"/><rect x="-2.6" y="1.5" width="5.2" height="3.2" rx=".4"/><rect x="2.8" y="1.5" width="5.2" height="3.2" rx=".4"/>
      <rect x="-5.4" y="-1.9" width="5.2" height="3.2" rx=".4"/><rect x="0" y="-1.9" width="5.2" height="3.2" rx=".4"/>
      <rect x="-2.6" y="-5.3" width="5.2" height="3.2" rx=".4"/>
    </g>
  </symbol>
  <symbol id="d-claypit" viewBox="-12 -7 24 14" overflow="visible">
    <ellipse cx="0" cy="1" rx="11" ry="5.5" fill="url(#a-clay)"/>
    <ellipse cx="0" cy="2" rx="7.5" ry="3.4" fill="#7a2c12"/>
    <path d="M-11 1q11-9 22 0" stroke="#f0a27e" stroke-width=".8" fill="none" opacity=".7"/>
  </symbol>
  <symbol id="d-peak" viewBox="-14 -14 28 24" overflow="visible">
    <ellipse cx="2" cy="9" rx="13" ry="2.4" fill="#000" opacity=".18"/>
    <path d="M-13 9-1-12 12 9Z" fill="url(#a-rockL)"/>
    <path d="M-1-12 12 9H2L-1-2Z" fill="url(#a-rockD)"/>
    <path d="M-1-12-5.3-4.8-3-5.8-1.4-3.6.4-5.6 2.4-4.4Z" fill="#fff"/>
  </symbol>
  <symbol id="d-boulder" viewBox="-6 -5 12 10" overflow="visible">
    <ellipse cx="1" cy="3.6" rx="5.5" ry="1.4" fill="#000" opacity=".2"/>
    <path d="M-5 3-3.5-2.5 0-4 4-2 5 3Z" fill="url(#a-rockL)"/><path d="M0-4 4-2 5 3H1Z" fill="url(#a-rockD)"/>
  </symbol>
  <symbol id="d-dune" viewBox="-14 -6 28 10" overflow="visible">
    <path d="M-14 4Q-5-6 4 1Q9-2 14 4Z" fill="url(#a-dune)"/>
    <path d="M-5-3.6Q0-.5 4 1" stroke="#d1ab5f" stroke-width=".8" fill="none"/>
  </symbol>
  <symbol id="d-cactus" viewBox="-6 -10 12 18" overflow="visible">
    <ellipse cx="1.5" cy="7.5" rx="4.5" ry="1.3" fill="#000" opacity=".2"/>
    <path d="M0 7V-8M0 0H-3.5V-4M0 2H3.5V-2.5" stroke="#3f9a4a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M-.6 6V-7.5" stroke="#7fd07a" stroke-width=".7" stroke-linecap="round"/>
  </symbol>
`

const defs = () => `
<defs>
  ${texDefs()}
  ${ART_DEFS}
  <radialGradient id="g-token" cx="42%" cy="36%" r="70%">
    <stop offset="0" stop-color="#fbf6ea"/><stop offset=".75" stop-color="#efe5cf"/><stop offset="1" stop-color="#d9caa6"/>
  </radialGradient>
  <radialGradient id="g-vignette" cx="50%" cy="50%" r="55%">
    <stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/>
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
    <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0b3a66" stop-opacity=".5"/>
  </radialGradient>
  <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="#000" flood-opacity=".45"/>
  </filter>
  <filter id="inner" x="-5%" y="-5%" width="110%" height="110%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/>
    <feComposite in="SourceAlpha" in2="b" operator="arithmetic" k2="1" k3="-1" result="edge"/>
    <feFlood flood-color="#000" flood-opacity=".22"/><feComposite in2="edge" operator="in"/>
  </filter>
</defs>`

type Item = { sym: string; w: number; h: number }
const SCENES: Record<Resource, { items: Item[]; slots: number; r: [number, number] }> = {
  forest: { items: [{ sym: 'tree', w: 18, h: 22 }, { sym: 'pine', w: 14, h: 23 }, { sym: 'tree', w: 16, h: 19 }, { sym: 'pine', w: 12, h: 20 }], slots: 13, r: [22, 36] },
  pasture: { items: [{ sym: 'sheep', w: 17, h: 13 }, { sym: 'sheep', w: 14, h: 11 }], slots: 4, r: [25, 32] },
  fields: { items: [{ sym: 'sheaf', w: 12, h: 19 }, { sym: 'sheaf', w: 10, h: 16 }], slots: 6, r: [25, 32] },
  hills: { items: [{ sym: 'bricks', w: 18, h: 14 }, { sym: 'claypit', w: 20, h: 12 }, { sym: 'bricks', w: 14, h: 11 }], slots: 5, r: [24, 32] },
  mountains: { items: [{ sym: 'peak', w: 28, h: 23 }, { sym: 'peak', w: 21, h: 18 }, { sym: 'boulder', w: 10, h: 9 }], slots: 6, r: [23, 32] },
  desert: { items: [{ sym: 'dune', w: 30, h: 11 }, { sym: 'cactus', w: 12, h: 18 }, { sym: 'dune', w: 24, h: 9 }], slots: 3, r: [8, 26] },
}

/** Tiny deterministic RNG per hex so a board always draws the same way. */
function hexRng(id: number) {
  let a = Math.imul(id + 1, 2654435761)
  return () => {
    a = Math.imul(a ^ (a >>> 15), 2246822519)
    a = Math.imul(a ^ (a >>> 13), 3266489917)
    return ((a ^= a >>> 16) >>> 0) / 4294967296
  }
}

function scene(res: Resource, x: number, y: number, id: number, clip: string): string {
  const rnd = hexRng(id)
  const { items, slots, r } = SCENES[res]
  const placed: { x: number; y: number; it: Item }[] = []
  const start = rnd() * Math.PI * 2
  for (let i = 0; i < slots; i++) {
    const a = start + (i / slots) * Math.PI * 2 + (rnd() - 0.5) * 0.35
    const rr = r[0] + rnd() * (r[1] - r[0])
    placed.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * 0.9, it: items[i % items.length] })
  }
  if (res === 'desert') placed.splice(0, placed.length,
    { x: x - 12, y: y + 28, it: items[0] }, { x: x + 20, y: y - 24, it: items[2] }, { x: x + 26, y: y + 12, it: items[2] },
    { x: x - 26, y: y - 12, it: items[1] }, { x: x - 6, y: y - 30, it: items[0] }, { x: x + 10, y: y + 30, it: items[1] })
  placed.sort((p, q) => p.y - q.y) // back to front
  let out = ''
  if (res === 'fields') {
    // furrowed crop rows across the tile
    let rows = ''
    for (let k = -60; k <= 60; k += 5) rows += `<line x1="${x - 60}" y1="${y + k}" x2="${x + 60}" y2="${y + k + 34}" stroke="${k % 10 ? '#d99b1f' : '#fff1b0'}" stroke-opacity="${k % 10 ? .32 : .28}" stroke-width="1.6"/>`
    out += `<g clip-path="url(#${clip})">${rows}</g>`
  }
  if (res === 'pasture') {
    for (let k = 0; k < 14; k++) {
      const a = rnd() * Math.PI * 2, rr = 18 + rnd() * 22
      out += `<circle cx="${(x + Math.cos(a) * rr).toFixed(1)}" cy="${(y + Math.sin(a) * rr).toFixed(1)}" r="${(0.7 + rnd() * 0.6).toFixed(1)}" fill="${['#fff7c2', '#ffffff', '#f7d3ef'][k % 3]}" opacity=".85"/>`
    }
  }
  for (const p of placed) {
    out += `<use href="#d-${p.it.sym}" x="${(p.x - p.it.w / 2).toFixed(1)}" y="${(p.y - p.it.h / 2).toFixed(1)}" width="${p.it.w}" height="${p.it.h}"/>`
  }
  return out
}

const hexPoints = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90)
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')

const RATIO: Record<HarborKind, string> = {
  any: '3:1', forest: '2:1', pasture: '2:1', fields: '2:1', hills: '2:1', mountains: '2:1',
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

export interface RenderOpts { heatmap: boolean; facedown: boolean }

const PAD = 64

export function renderBoard(b: Board, ro: RenderOpts): string {
  const { layout, tiles, harbors } = b
  const cx = layout.width / 2
  const cy = layout.height / 2
  let sea = '', sand = '', land = '', tokens = '', ports = '', heat = ''

  // Ocean and beach, built from enlarged hex silhouettes so they follow the island's outline.
  const seaHex = layout.hexes.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.7)}"/>`).join('')
  const coastal = layout.hexes.filter((h) => h.coastal)
  sea = `<g ${tex('sea', '#2f8fd0')}>${seaHex}</g>
    <g fill="#56d0d6" fill-opacity=".6" filter="url(#shallows)">${coastal.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.32)}"/>`).join('')}</g>
    <clipPath id="seaClip">${seaHex}</clipPath>
    <rect x="${-PAD}" y="${-PAD}" width="${layout.width + 2 * PAD}" height="${layout.height + 2 * PAD}" fill="url(#g-deep)" clip-path="url(#seaClip)"/>`
  sand = `<g ${tex('sand', '#f1dca2')}>${layout.hexes.filter((h) => h.coastal)
    .map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.09)}"/>`).join('')}</g>`
  const surf = `<g fill="none" stroke="#e9f1f2" stroke-opacity=".35" stroke-width="2.5">${layout.hexes.filter((h) => h.coastal)
    .map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.15)}"/>`).join('')}</g>`

  layout.hexes.forEach((h, i) => {
    const t = tiles[h.id]
    const pts = hexPoints(h.x, h.y, HEX_SIZE - 0.5)
    land += `<g class="tile" style="animation-delay:${i * 22}ms">
      <clipPath id="c${h.id}"><polygon points="${pts}"/></clipPath>
      <polygon points="${pts}" ${tex(t.resource, BASE[t.resource])}/>
      <g clip-path="url(#c${h.id})">${scene(t.resource, h.x, h.y, h.id + tiles.length * 31, `c${h.id}`)}</g>
      <polygon points="${pts}" fill="#000" filter="url(#inner)"/>
      <polygon points="${pts}" fill="#000" filter="url(#bevel)" style="mix-blend-mode:screen" opacity=".9"/>
      <polygon points="${pts}" fill="none" stroke="#efe6cf" stroke-opacity=".85" stroke-width="1.6" stroke-linejoin="round"/>
      <g class="back"><polygon points="${pts}" fill="#2a2f36" stroke="#efe6cf" stroke-opacity=".6" stroke-width="1.6"/>
        <polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 0.72)}" fill="none" stroke="#c8a96a" stroke-opacity=".5" stroke-width="1"/>
        <circle cx="${h.x}" cy="${h.y}" r="3" fill="#c8a96a" fill-opacity=".6"/></g>
    </g>`
    if (t.number != null) {
      const hot = t.number === 6 || t.number === 8
      const ink = hot ? '#9e1b1b' : '#1f1d1a'
      const p = pips(t.number)
      let dots = ''
      for (let k = 0; k < p; k++) dots += `<circle cx="${(h.x + (k - (p - 1) / 2) * 3.8).toFixed(1)}" cy="${h.y + 10.5}" r="1.25" fill="${ink}"/>`
      tokens += `<g class="token" style="animation-delay:${300 + i * 22}ms">
        <circle cx="${h.x}" cy="${h.y + 1.6}" r="17" fill="#a8946a" filter="url(#shadow)"/>
        <circle cx="${h.x}" cy="${h.y}" r="17" fill="url(#g-token)"/>
        <circle cx="${h.x}" cy="${h.y}" r="15.2" fill="none" stroke="#b9a479" stroke-width=".6"/>
        <text x="${h.x}" y="${h.y + 4.6}" text-anchor="middle" font-size="${hot ? 18 : 16}" font-weight="700" fill="${ink}" class="num">${t.number}</text>${dots}</g>`
    }
  })

  for (const hb of harbors) {
    const a = layout.vertices.get(hb.edge.a)!
    const c = layout.vertices.get(hb.edge.b)!
    const mx = (a.x + c.x) / 2
    const my = (a.y + c.y) / 2
    const d = Math.hypot(mx - cx, my - cy)
    const ox = (mx - cx) / d, oy = (my - cy) / d
    const px = mx + ox * HEX_SIZE * 0.82
    const py = my + oy * HEX_SIZE * 0.82
    for (const v of [a, c]) {
      // weathered timber jetty
      const len = Math.hypot(px - v.x, py - v.y)
      const ux = (px - v.x) / len, uy = (py - v.y) / len
      const nx = -uy, ny = ux
      const end = len - 15
      ports += `<polygon points="${v.x + nx * 3},${v.y + ny * 3} ${v.x + ux * end + nx * 3},${v.y + uy * end + ny * 3} ${v.x + ux * end - nx * 3},${v.y + uy * end - ny * 3} ${v.x - nx * 3},${v.y - ny * 3}" fill="#6b5236" stroke="#3e2f1f" stroke-width=".6"/>`
      for (let s = 4; s < end; s += 3.2) {
        const qx = v.x + ux * s, qy = v.y + uy * s
        ports += `<line x1="${(qx - nx * 3).toFixed(1)}" y1="${(qy - ny * 3).toFixed(1)}" x2="${(qx + nx * 3).toFixed(1)}" y2="${(qy + ny * 3).toFixed(1)}" stroke="#3e2f1f" stroke-opacity=".55" stroke-width=".5"/>`
      }
    }
    const swatch = hb.kind === 'any'
      ? `<circle cx="${px}" cy="${py - 4}" r="7.5" fill="none" stroke="#c8a96a" stroke-width="1"/><path d="M${px} ${py - 11}v14M${px - 7} ${py - 4}h14" stroke="#c8a96a" stroke-width=".8"/>`
      : `<circle cx="${px}" cy="${py - 4}" r="8" ${tex(hb.kind, BASE[hb.kind])}/><circle cx="${px}" cy="${py - 4}" r="8" fill="none" stroke="#efe6cf" stroke-opacity=".7" stroke-width=".8"/>`
    ports += `<g filter="url(#shadow)"><circle cx="${px}" cy="${py}" r="16.5" fill="#1b2330" stroke="#c8a96a" stroke-width="1.2"/></g>
      ${swatch}
      <text x="${px}" y="${py + 11.5}" text-anchor="middle" font-size="7.5" font-weight="600" letter-spacing=".5" fill="#efe6cf" class="ui">${RATIO[hb.kind]}</text>`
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

  const vb = `${-PAD} ${-PAD} ${layout.width + 2 * PAD} ${layout.height + 2 * PAD}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Generated board" class="${ro.facedown ? 'facedown' : ''}">
    <style>.num{font-family:'Cormorant Garamond',Georgia,serif;font-feature-settings:'lnum' 1;font-variant-numeric:lining-nums}.ui{font-family:Inter,system-ui,sans-serif}</style>
    ${defs()}${sea}${surf}${sand}<g>${ports}</g>
    <g filter="url(#landShadow)">${layout.hexes.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE)}"/>`).join('')}</g><g>${land}</g><g>${tokens}</g><g class="heat">${heat}</g>
  </svg>`
}
