import { HEX_SIZE } from './engine/layout'
import { pips, rankSpots } from './engine/score'
import type { Board, HarborKind, Resource } from './engine/types'

/*
 * Original, procedurally generated terrain: every texture is SVG noise + lighting,
 * so each tile looks like a patch of aerial landscape and no two tiles are identical.
 * Colors follow the familiar table conventions so the screen matches the physical pieces.
 */

export const BASE: Record<Resource, string> = {
  forest: '#2e5a2c',
  pasture: '#7fa64a',
  fields: '#d6b04a',
  hills: '#b4593a',
  mountains: '#7d7a78',
  desert: '#d9c08a',
}

interface Tex {
  freq: string // turbulence base frequency (x y)
  octaves: number
  scale: number // relief height
  elevation: number // light angle
  tint?: { freq: string; color: string; amount: number } // low-frequency color mottling
  snow?: boolean
}

const TEX: Record<Resource | 'sea' | 'sand', Tex> = {
  forest: { freq: '0.16', octaves: 4, scale: 5, elevation: 38, tint: { freq: '0.03', color: '#1c3d1d', amount: 0.55 } },
  pasture: { freq: '0.3 0.22', octaves: 3, scale: 1.3, elevation: 55, tint: { freq: '0.025', color: '#4f7a35', amount: 0.55 } },
  fields: { freq: '0.02 0.32', octaves: 3, scale: 1.1, elevation: 55, tint: { freq: '0.03', color: '#a9852e', amount: 0.55 } },
  hills: { freq: '0.05 0.09', octaves: 5, scale: 4, elevation: 40, tint: { freq: '0.03', color: '#8a3b22', amount: 0.45 } },
  mountains: { freq: '0.045', octaves: 6, scale: 9, elevation: 32, snow: true, tint: { freq: '0.02', color: '#5a5854', amount: 0.4 } },
  desert: { freq: '0.025 0.11', octaves: 3, scale: 1.5, elevation: 52, tint: { freq: '0.02', color: '#e6d3a4', amount: 0.5 } },
  sea: { freq: '0.02 0.07', octaves: 3, scale: 1.6, elevation: 60, tint: { freq: '0.008', color: '#123a5a', amount: 0.6 } },
  sand: { freq: '0.25', octaves: 2, scale: 0.8, elevation: 60 },
}

function textureFilter(id: string, t: Tex, seed: number): string {
  const tint = t.tint
    ? `<feTurbulence type="fractalNoise" baseFrequency="${t.tint.freq}" numOctaves="2" seed="${seed + 7}" result="m"/>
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
    <feTurbulence type="fractalNoise" baseFrequency="${t.freq}" numOctaves="${t.octaves}" seed="${seed}" result="noise"/>
    <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="h"/>
    ${tint}
    <feDiffuseLighting in="h" surfaceScale="${t.scale}" diffuseConstant="1.15" lighting-color="#fff" result="light">
      <feDistantLight azimuth="225" elevation="${t.elevation}"/>
    </feDiffuseLighting>
    <feBlend in="tinted" in2="light" mode="multiply" result="shaded"/>
    ${snow}
    <feComposite in="shaded2" in2="SourceAlpha" operator="in"/>
  </filter>`
}

const DEFS = `
<defs>
  ${Object.entries(TEX).map(([k, t], i) => textureFilter(`t-${k}`, t, 11 + i * 17)).join('')}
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
    <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#04101c" stop-opacity=".55"/>
  </radialGradient>
  <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="#000" flood-opacity=".45"/>
  </filter>
  <filter id="inner" x="-5%" y="-5%" width="110%" height="110%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/>
    <feComposite in="SourceAlpha" in2="b" operator="arithmetic" k2="1" k3="-1" result="edge"/>
    <feFlood flood-color="#000" flood-opacity=".35"/><feComposite in2="edge" operator="in"/>
  </filter>
</defs>`

const hexPoints = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90)
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')

const RATIO: Record<HarborKind, string> = {
  any: '3:1', forest: '2:1', pasture: '2:1', fields: '2:1', hills: '2:1', mountains: '2:1',
}

export interface RenderOpts { heatmap: boolean; facedown: boolean }

const PAD = 80

export function renderBoard(b: Board, ro: RenderOpts): string {
  const { layout, tiles, harbors } = b
  const cx = layout.width / 2
  const cy = layout.height / 2
  let sea = '', sand = '', land = '', tokens = '', ports = '', heat = ''

  // Ocean and beach, built from enlarged hex silhouettes so they follow the island's outline.
  const seaHex = layout.hexes.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.7)}"/>`).join('')
  const coastal = layout.hexes.filter((h) => h.coastal)
  sea = `<g fill="#245b80" filter="url(#t-sea)">${seaHex}</g>
    <g fill="#3f9bab" fill-opacity=".55" filter="url(#shallows)">${coastal.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.32)}"/>`).join('')}</g>
    <clipPath id="seaClip">${seaHex}</clipPath>
    <rect x="${-PAD}" y="${-PAD}" width="${layout.width + 2 * PAD}" height="${layout.height + 2 * PAD}" fill="url(#g-deep)" clip-path="url(#seaClip)"/>`
  sand = `<g fill="#d8c393" filter="url(#t-sand)">${layout.hexes.filter((h) => h.coastal)
    .map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.09)}"/>`).join('')}</g>`
  const surf = `<g fill="none" stroke="#e9f1f2" stroke-opacity=".35" stroke-width="2.5">${layout.hexes.filter((h) => h.coastal)
    .map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE * 1.15)}"/>`).join('')}</g>`

  layout.hexes.forEach((h, i) => {
    const t = tiles[h.id]
    const pts = hexPoints(h.x, h.y, HEX_SIZE - 0.5)
    land += `<g class="tile" style="animation-delay:${i * 22}ms">
      <polygon points="${pts}" fill="${BASE[t.resource]}" filter="url(#t-${t.resource})"/>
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
      : `<circle cx="${px}" cy="${py - 4}" r="8" fill="${BASE[hb.kind]}" filter="url(#t-${hb.kind})"/><circle cx="${px}" cy="${py - 4}" r="8" fill="none" stroke="#efe6cf" stroke-opacity=".7" stroke-width=".8"/>`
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
    ${DEFS}${sea}${surf}${sand}<g>${ports}</g>
    <g filter="url(#landShadow)">${layout.hexes.map((h) => `<polygon points="${hexPoints(h.x, h.y, HEX_SIZE)}"/>`).join('')}</g><g>${land}</g><g>${tokens}</g><g class="heat">${heat}</g>
  </svg>`
}
