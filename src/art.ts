import type { Producing, Resource } from './engine/types'

/*
 * Original hand-painted tile art. Everything is drawn from code: a painted base, loose brush strokes,
 * and small illustrated landscape pieces (trees, sheep, windmills, kilns, peaks, dunes) packed so each
 * tile reads like a little painted landscape. Colors follow the familiar table conventions.
 */

export type Rnd = () => number

const f = (n: number) => n.toFixed(1)
const f2 = (n: number) => n.toFixed(2)
const lerp = ([a, b]: [number, number], t: number) => a + (b - a) * t

/** Tiny deterministic RNG so a board always paints the same way. */
export function hexRng(seed: number): Rnd {
  let a = Math.imul(seed + 1, 2654435761)
  return () => {
    a = Math.imul(a ^ (a >>> 15), 2246822519)
    a = Math.imul(a ^ (a >>> 13), 3266489917)
    return ((a ^= a >>> 16) >>> 0) / 4294967296
  }
}

/** [light, mid, dark] per terrain */
export const PALETTE: Record<Resource, [string, string, string]> = {
  forest: ['#3f9b4b', '#2b7c3b', '#185226'],
  pasture: ['#b2e275', '#8fcc58', '#62a039'],
  fields: ['#fadb6c', '#efbd36', '#c98f17'],
  hills: ['#e98050', '#cc5a31', '#973818'],
  mountains: ['#a9b3bf', '#87929f', '#5a6573'],
  desert: ['#f8e9bf', '#ecd497', '#cfae66'],
  gold: ['#ffe27a', '#e9b730', '#a8780f'],
  lake: ['#8fd3f0', '#45a6dc', '#1f6ca3'],
  sea: ['#5fb0e0', '#2f86c4', '#1b5d93'],
}

export const BASE: Record<Resource, string> = Object.fromEntries(
  Object.entries(PALETTE).map(([k, v]) => [k, v[1]]),
) as Record<Resource, string>

/* ---------------------------------- shared pieces ---------------------------------- */

const PIECES = `
  <linearGradient id="g-hull" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8a5530"/><stop offset="1" stop-color="#4a2a14"/></linearGradient>
  <linearGradient id="g-sail" x1="0" x2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset=".7" stop-color="#f1e6cc"/><stop offset="1" stop-color="#d8c8a2"/></linearGradient>
  <pattern id="rows-h" width="6" height="3.4" patternUnits="userSpaceOnUse"><path d="M0 2.7H6" stroke="#9c6a0c" stroke-opacity=".32" stroke-width=".9"/><path d="M0 .9H6" stroke="#fff6c8" stroke-opacity=".4" stroke-width=".6"/></pattern>
  <pattern id="rows-v" width="3.4" height="6" patternUnits="userSpaceOnUse"><path d="M2.7 0V6" stroke="#9c6a0c" stroke-opacity=".32" stroke-width=".9"/><path d="M.9 0V6" stroke="#fff6c8" stroke-opacity=".4" stroke-width=".6"/></pattern>
  <linearGradient id="g-rocklit" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e3e8ee"/><stop offset=".55" stop-color="#a7b3c0"/><stop offset="1" stop-color="#8292a3"/></linearGradient>
  <linearGradient id="g-rockdark" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#586678"/><stop offset=".6" stop-color="#4b5869"/><stop offset="1" stop-color="#66778a"/></linearGradient>
  <linearGradient id="g-mist" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a9bccd" stop-opacity="0"/><stop offset="1" stop-color="#a9bccd" stop-opacity=".9"/></linearGradient>
  <linearGradient id="g-slip" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c8964a"/><stop offset="1" stop-color="#e6c27a" stop-opacity=".25"/></linearGradient>
  <linearGradient id="g-haze" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a9d8c4" stop-opacity="0"/><stop offset="1" stop-color="#a9d8c4" stop-opacity=".8"/></linearGradient>
  <linearGradient id="g-stone" x1="0" x2="1"><stop offset="0" stop-color="#f1e8d8"/><stop offset=".5" stop-color="#cfc3ae"/><stop offset="1" stop-color="#8d816f"/></linearGradient>
  <linearGradient id="g-roof" x1="0" x2="1"><stop offset="0" stop-color="#7fa3c7"/><stop offset=".5" stop-color="#476d95"/><stop offset="1" stop-color="#27435f"/></linearGradient>
  <radialGradient id="g-puff"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".55" stop-color="#f3f7fb" stop-opacity=".5"/><stop offset="1" stop-color="#e6eef5" stop-opacity="0"/></radialGradient>
  <path id="wave" d="M-6 0q3-3 6 0t6 0" fill="none" stroke-linecap="round"/>

  ${pine('f-pine1', '#1c5a2b', '#2f8443', '#4ea45c')}
  ${pine('f-pine2', '#226a33', '#3b9a4e', '#63b86c')}
  ${oak('f-oak1', ['#22703a', '#3a9549', '#1d6230', '#86d375'])}
  ${oak('f-oak2', ['#4d9636', '#74b648', '#3b7a2a', '#c1e57f'])}

  <g id="f-sheep">
    <ellipse cx="1" cy="0" rx="7.5" ry="1.8" fill="#2d5a1a" opacity=".3"/>
    <path d="M-4.5-3.5v3.4M-1.8-3v3M2.2-3v3M4.6-3.5v3.4" stroke="#2f2a25" stroke-width="1.2" stroke-linecap="round"/>
    <g fill="#f1ede4" stroke="#bdb4a2" stroke-width=".4">
      <circle cx="-4.6" cy="-7" r="3.4"/><circle cx="-1" cy="-8.6" r="3.7"/><circle cx="2.8" cy="-7.6" r="3.4"/>
      <circle cx="-2.6" cy="-5" r="3.2"/><circle cx="1.8" cy="-5" r="3.2"/><circle cx="4.8" cy="-5.4" r="2.6"/>
    </g>
    <circle cx="-1.8" cy="-10" r="1.7" fill="#fff"/><circle cx="-5" cy="-8.6" r="1.2" fill="#fff" opacity=".8"/>
    <ellipse cx="7.2" cy="-7.2" rx="2.4" ry="2" fill="#2f2a25"/>
    <ellipse cx="6.1" cy="-9" rx="1.1" ry=".55" fill="#2f2a25" transform="rotate(-25 6.1 -9)"/>
    <circle cx="8" cy="-7.7" r=".45" fill="#fff"/>
  </g>

  <g id="f-sheaf">
    ${[-26, 26, -13, 13, 0].map((r) => `<use href="#f-ear" transform="rotate(${r})"/>`).join('')}
    <path d="M-2.6-5.4Q0-4.2 2.6-5.4" stroke="#a8431e" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  </g>

  <g id="f-bale">
    <ellipse cx="1.4" cy=".2" rx="5.6" ry="1.5" fill="#6b4a0e" opacity=".35"/>
    <path d="M-3-6.4H2.6a3.2 3.2 0 0 1 0 6.4H-3Z" fill="#d39a26"/><path d="M-3-6.4H2.6a3 3 0 0 1 2 .8H-3Z" fill="#f6d67a"/>
    <circle cx="-2.6" cy="-3.2" r="3.2" fill="#f0c650" stroke="#a06f14" stroke-width=".5"/>
    <path d="M-2.6-3.2m-1.8 0a1.8 1.8 0 1 1 1.8 1.8M-2.6-3.2m-.6 0a.7.7 0 1 1 .7.7" fill="none" stroke="#a06f14" stroke-width=".5"/>
  </g>
  <g id="f-ear">
    <path d="M0 0V-9" stroke="#a8770f" stroke-width=".7"/>
    <path d="M0-16.5C1.7-14.6 1.9-10.6 0-8.2C-1.9-10.6-1.7-14.6 0-16.5Z" fill="#f3c23c" stroke="#96660d" stroke-width=".45"/>
    <path d="M-.4-15.2C-1.3-13.4-1.2-11-.4-9.4" stroke="#fff0b0" stroke-width=".6" fill="none"/>
    <path d="M0-16.5v-2.4M-1-15-2.1-18M1-15 2.1-18" stroke="#d9a42c" stroke-width=".35"/>
  </g>

  <g id="f-mill">
    <ellipse cx="3" cy="0" rx="7" ry="2" fill="#6b4a0e" opacity=".35"/>
    <path d="M-4.5 0-3-15H3L4.5 0Z" fill="#f3e9d2"/>
    <path d="M.4 0V-15H3L4.5 0Z" fill="#cbbd9c"/>
    <path d="M-1.2 0v-3.4a1.2 1.2 0 0 1 2.4 0V0Z" fill="#5b3a1e"/>
    <rect x="-.8" y="-10" width="1.6" height="2" fill="#5b3a1e"/>
    <path d="M-4.2-14.6 0-20.5l4.2 5.9Z" fill="#b0452b"/>
    <path d="M0-20.5l4.2 5.9H0Z" fill="#7e2f1c"/>
  </g>
  <g id="f-sails">
    ${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a})"><path d="M0 0V-12" stroke="#5b3a1e" stroke-width=".9"/><rect x=".5" y="-12" width="3.2" height="9" fill="#faf4e6" stroke="#5b3a1e" stroke-width=".4"/><path d="M.5-9H3.7M.5-6H3.7" stroke="#5b3a1e" stroke-width=".3"/></g>`).join('')}
    <circle r="1.2" fill="#5b3a1e"/>
  </g>

  <g id="f-bricks">
    <ellipse cx="1.5" cy="0" rx="9" ry="2" fill="#4a1a08" opacity=".35"/>
    <g fill="#d9653a" stroke="#7d2c12" stroke-width=".5">
      <rect x="-8" y="-3.4" width="5.2" height="3.2" rx=".3"/><rect x="-2.6" y="-3.4" width="5.2" height="3.2" rx=".3"/><rect x="2.8" y="-3.4" width="5.2" height="3.2" rx=".3"/>
      <rect x="-5.4" y="-6.8" width="5.2" height="3.2" rx=".3"/><rect x="0" y="-6.8" width="5.2" height="3.2" rx=".3"/>
      <rect x="-2.6" y="-10.2" width="5.2" height="3.2" rx=".3"/>
    </g>
    <path d="M-7.6-3H-3.2M-2.2-3H2.2M3.2-3H7.6M-5-6.4H-.6M.4-6.4H4.8M-2.2-9.8H2.2" stroke="#f6a57c" stroke-width=".6"/>
  </g>

  <g id="f-kiln">
    <ellipse cx="2" cy="0" rx="8.5" ry="2" fill="#4a1a08" opacity=".35"/>
    <rect x="2.6" y="-15.5" width="2.6" height="7" fill="#b27a50"/>
    <path d="M-7 0Q-7-11 0-11Q7-11 7 0Z" fill="#e9bd92"/>
    <path d="M0-11Q7-11 7 0H1.5Z" fill="#b27a50"/>
    <path d="M-6.3-3H6.3M-5.2-6.5H5.2M-3-9.4H3" stroke="#7a4526" stroke-opacity=".5" stroke-width=".5"/>
    <path d="M-2.6 0v-3a2.6 2.6 0 0 1 5.2 0V0Z" fill="#2a0f06"/>
    <path d="M-2 0v-2.6a2 2 0 0 1 4 0V0Z" fill="#ff9a3a" opacity=".6"/>
    <circle cx="4.4" cy="-18" r="1.8" fill="#ece6de" opacity=".6"/><circle cx="5.8" cy="-21.6" r="2.4" fill="#ece6de" opacity=".42"/><circle cx="8.2" cy="-25.6" r="3" fill="#ece6de" opacity=".25"/>
  </g>

  <g id="f-mine">
    <path d="M-4 0V-4.5a4 4 0 0 1 8 0V0Z" fill="#1b1815"/>
    <path d="M-4.6 0V-6.2M4.6 0V-6.2" stroke="#6b4a2a" stroke-width="1.3"/>
    <path d="M-5.8-6.2H5.8" stroke="#7d5a34" stroke-width="1.6"/>
    <path d="M-1.6 0-3 6M1.6 0 3 6" stroke="#5b4630" stroke-width=".6"/>
    <path d="M-2 1.5H2M-2.4 3.2H2.4M-2.8 4.9H2.8" stroke="#5b4630" stroke-width=".5"/>
  </g>

  <g id="f-boulder">
    <ellipse cx="1" cy="0" rx="5.5" ry="1.4" fill="#000" opacity=".22"/>
    <path d="M-5-.6-3.5-6 0-7.5 4-5.5 5-.6Z" fill="#c3cbd4"/><path d="M0-7.5 4-5.5 5-.6H1Z" fill="#7c8794"/>
  </g>
  <g id="f-rock">
    <ellipse cx="1" cy="0" rx="4.5" ry="1.2" fill="#6b4a14" opacity=".3"/>
    <path d="M-4-.4-2.6-4.4.6-5.4 3.6-3.4 4-.4Z" fill="#c9a774"/><path d="M.6-5.4 3.6-3.4 4-.4H.8Z" fill="#9b7a48"/>
  </g>
  <g id="f-cactus">
    <ellipse cx="2" cy="0" rx="4.5" ry="1.3" fill="#8a6a2a" opacity=".35"/>
    <path d="M0 0V-15M0-6H-4V-10.5M0-3.8H4V-8.6" stroke="#2f7a3a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M-.8-1V-14.6M-4.7-7V-10.4M3.3-4.6V-8.4" stroke="#79c97b" stroke-width=".8" stroke-linecap="round"/>
  </g>
  <g id="f-peakicon">
    <path d="M-8 0-1.5-11 5 0Z" fill="#c4ccd6"/><path d="M-1.5-11 5 0H.5L-.5-5Z" fill="#7c8794"/><path d="M-1.5-11-4-6.8-2.4-7.4-1-5.6.2-7.6Z" fill="#fff"/>
  </g>

  <g id="ship">
    <path d="M-17 4.5q4-2 8 0t8 0 8 0 8 0 8 0" fill="none" stroke="#e8f6ff" stroke-opacity=".75" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M-15-5H15Q13 3.6 8 5.4H-9Q-14 2.8-15-5Z" fill="url(#g-hull)" stroke="#2f1a0b" stroke-width=".6"/>
    <path d="M-14.4-2.6H14.2M-12.6.6H12.4" stroke="#2f1a0b" stroke-opacity=".45" stroke-width=".5"/>
    <path d="M-15.4-5.4H15.4" stroke="#c99560" stroke-width="1.1"/>
    <rect x="-.9" y="-35" width="1.8" height="30" fill="#4a2f1a"/>
    <path d="M-12-31Q0-28.4 12-31L13-11.6Q0-9 -13-11.6Z" fill="url(#g-sail)" stroke="#a8936a" stroke-width=".5"/>
    <path d="M-12.5-21.3Q0-18.8 12.5-21.3" fill="none" stroke="#bfae86" stroke-width=".4"/>
    <path d="M-13-31.4H13" stroke="#4a2f1a" stroke-width="1"/>
    <path d="M.9-35 8.2-33.2.9-31.4Z" fill="#b23a2a"/>
    <path d="M0-35 15.4-5.4M0-35-15.4-5.4" stroke="#3a2818" stroke-opacity=".55" stroke-width=".35"/>
  </g>
`

function pine(id: string, dark: string, mid: string, light: string): string {
  const tiers: [number, number, number][] = [[7.2, -3, -13], [5.9, -8, -17.5], [4.4, -12.5, -21.8]]
  return `<g id="${id}">
    <ellipse cx="2.5" cy="0" rx="6" ry="1.8" fill="#0b2e14" opacity=".35"/>
    <rect x="-.9" y="-4.2" width="1.8" height="4.4" fill="#5a3a1d"/>
    ${tiers.map(([w, by, ty]) => `<path d="M${-w} ${by}L0 ${ty}L${w} ${by}Q0 ${by + 1.8} ${-w} ${by}Z" fill="${dark}"/>
      <path d="M${-w} ${by}L0 ${ty}L.6 ${by + 1.5}Q${-w * 0.5} ${by + 1.5} ${-w} ${by}Z" fill="${mid}"/>
      <path d="M${-w * 0.55} ${by - 1}L0 ${ty + 1}" stroke="${light}" stroke-width=".8" stroke-linecap="round" opacity=".8"/>`).join('')}
  </g>`
}

function oak(id: string, [base, light, dark, glint]: string[]): string {
  return `<g id="${id}">
    <ellipse cx="3" cy="0" rx="7" ry="2" fill="#0b2e14" opacity=".35"/>
    <path d="M-1.1 0-.7-7H.7L1.1 0Z" fill="#5a3a1d"/>
    <circle cx="0" cy="-11" r="6.8" fill="${base}"/>
    <circle cx="3" cy="-8.8" r="4.2" fill="${dark}"/>
    <circle cx="-2.4" cy="-12.6" r="4.8" fill="${light}"/>
    <circle cx="1.6" cy="-15" r="3" fill="${light}" opacity=".7"/>
    <circle cx="-3.3" cy="-14.2" r="2.1" fill="${glint}" opacity=".6"/>
  </g>`
}

/* ------------------------------- painted base per tile ------------------------------- */

export function terrainDefs(): string {
  return `${Object.entries(PALETTE).map(([k, [l, m, d]]) =>
    `<linearGradient id="pg-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${l}"/><stop offset=".5" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></linearGradient>`).join('')}
    ${PIECES}`
}

interface StrokeOpts { len: [number, number]; w: [number, number]; op: [number, number]; angle?: number; jitter?: number }

/** Loose, slightly curved brush strokes scattered over a tile. */
function strokes(rnd: Rnd, x: number, y: number, n: number, colors: string[], o: StrokeOpts): string {
  let s = '<g fill="none" stroke-linecap="round">'
  for (let i = 0; i < n; i++) {
    const px = x + (rnd() * 2 - 1) * 46
    const py = y + (rnd() * 2 - 1) * 52
    const a = (o.angle ?? rnd() * Math.PI) + (rnd() - 0.5) * (o.jitter ?? 0.5)
    const L = lerp(o.len, rnd())
    const dx = (Math.cos(a) * L) / 2, dy = (Math.sin(a) * L) / 2
    const bend = (rnd() - 0.5) * L * 0.5
    s += `<path d="M${f(px - dx)} ${f(py - dy)}Q${f(px - Math.sin(a) * bend)} ${f(py + Math.cos(a) * bend)} ${f(px + dx)} ${f(py + dy)}" stroke="${colors[i % colors.length]}" stroke-width="${f(lerp(o.w, rnd()))}" stroke-opacity="${f2(lerp(o.op, rnd()))}"/>`
  }
  return s + '</g>'
}

const use = (id: string, x: number, y: number, sx = 1, sy = sx) =>
  `<use href="#${id}" transform="translate(${f(x)} ${f(y)}) scale(${f2(sx)} ${f2(sy)})"/>`

/** Points on a ring around the tile center, avoiding the number token in the middle. */
function ring(rnd: Rnd, x: number, y: number, n: number, r: [number, number]) {
  const start = rnd() * Math.PI * 2
  return Array.from({ length: n }, (_, i) => {
    const a = start + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.4
    const rr = lerp(r, rnd())
    return { x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * 0.92 }
  })
}

/* ---------------------------------- the six terrains ---------------------------------- */

function forest(x: number, y: number, rnd: Rnd): string {
  let s = `<rect x="${f(x - 50)}" y="${f(y - 54)}" width="100" height="108" fill="#174a26"/>`
  // rows of trees, back to front: hazy and cool in the distance, bright and warm up close
  const rows = 11
  for (let r = 0; r < rows; r++) {
    const depth = r / (rows - 1)
    const by = y - 43 + r * 10
    const row: { x: number; y: number }[] = []
    for (let tx = x - 52 + rnd() * 9; tx < x + 54; tx += 9.5 + rnd() * 5) row.push({ x: tx, y: by + (rnd() - 0.5) * 5 })
    row.sort((p, q) => p.y - q.y)
    for (const t of row) {
      const k = rnd()
      const id = k < 0.12 ? 'f-oak1' : k < 0.24 ? 'f-oak2' : k < 0.5 ? 'f-pine1' : 'f-pine2'
      s += use(id, t.x, t.y, 0.86 + depth * 0.36 + rnd() * 0.2)
    }
    if (r < 7) s += `<rect x="${f(x - 50)}" y="${f(by - 26)}" width="100" height="30" fill="url(#g-haze)" opacity="${f2(0.34 - depth * 0.4)}"/>`
  }
  return s
}

function pasture(x: number, y: number, rnd: Rnd): string {
  let s = ''
  // rolling meadows, back to front
  const bands: [number, string][] = [[-34, '#a3d96b'], [-10, '#8fcb58'], [14, '#a8dd70'], [38, '#88c552']]
  for (const [oy, col] of bands) {
    const yb = y + oy + (rnd() - 0.5) * 6
    const h = 10 + rnd() * 9
    const cxp = x + (rnd() - 0.5) * 50
    const ye = yb + (rnd() - 0.5) * 10
    s += `<path d="M${f(x - 60)} ${f(yb + 6)}Q${f(cxp)} ${f(yb - h)} ${f(x + 60)} ${f(ye)}V${f(y + 62)}H${f(x - 60)}Z" fill="${col}"/>
      <path d="M${f(x - 60)} ${f(yb + 6)}Q${f(cxp)} ${f(yb - h)} ${f(x + 60)} ${f(ye)}" fill="none" stroke="#d2f39b" stroke-width="1.3" stroke-opacity=".6"/>`
  }
  s += strokes(rnd, x, y, 70, ['#5f9e37', '#c8ef8f', '#74b545'], { len: [2.5, 5], w: [0.7, 1.1], op: [0.5, 0.85], angle: -Math.PI / 2, jitter: 0.7 })
  // a wooden fence winding across the lower meadow
  const fy = y + 18 + rnd() * 12
  const fx0 = x - 52, fx1 = x + 52, fcx = x + (rnd() - 0.5) * 30, fcy = fy + 16, fy1 = fy - 8 + rnd() * 10
  const q = (t: number) => ({
    x: (1 - t) ** 2 * fx0 + 2 * (1 - t) * t * fcx + t * t * fx1,
    y: (1 - t) ** 2 * fy + 2 * (1 - t) * t * fcy + t * t * fy1,
  })
  for (const dy of [-2.4, -4.8]) s += `<path d="M${f(fx0)} ${f(fy + dy)}Q${f(fcx)} ${f(fcy + dy)} ${f(fx1)} ${f(fy1 + dy)}" fill="none" stroke="#7a5532" stroke-width=".9"/>`
  for (let t = 0; t <= 1.001; t += 1 / 14) {
    const p = q(t)
    s += `<rect x="${f(p.x - 0.6)}" y="${f(p.y - 6)}" width="1.2" height="6.4" fill="#5d3f22"/>`
  }
  for (let k = 0; k < 22; k++) {
    s += `<circle cx="${f(x + (rnd() * 2 - 1) * 40)}" cy="${f(y + (rnd() * 2 - 1) * 44)}" r="${f(0.6 + rnd() * 0.6)}" fill="${['#fff7c2', '#ffffff', '#f7c6e6', '#ffd86b'][k % 4]}" opacity=".9"/>`
  }
  const items = ring(rnd, x, y, 5, [31, 35]).map((p, i) => ({ ...p, i }))
  items.sort((p, q) => p.y - q.y)
  for (const p of items) {
    if (p.i === 4) s += use(rnd() < 0.5 ? 'f-oak1' : 'f-oak2', p.x, p.y + 6, 1.1)
    else s += use('f-sheep', p.x, p.y + 5, (rnd() < 0.5 ? -1 : 1) * (0.9 + rnd() * 0.25), 0.9 + rnd() * 0.2)
  }
  return s
}

/** Rolling land drawn back to front: each band is a filled hill with a lit crest. Returns the crest so details can follow it. */
interface Crest { y: (px: number) => number; path: (dy: number) => string }
function crest(x: number, yb: number, h: number, peak: number, tilt: number): Crest {
  // quadratic from (x-60, yb+tilt) through a control point above the middle to (x+60, yb-tilt)
  const cy = yb - h * 2
  const at = (t: number, a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c
  return {
    path: (dy) => `M${f(x - 60)} ${f(yb + tilt + dy)}Q${f(x + peak)} ${f(cy + dy)} ${f(x + 60)} ${f(yb - tilt + dy)}`,
    y: (px) => {
      let lo = 0, hi = 1
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (at(m, x - 60, x + peak, x + 60) < px) lo = m; else hi = m }
      return at(lo, yb + tilt, cy, yb - tilt)
    },
  }
}

/** Wheat country: rolling gold fields with curved furrows, hedgerows, a mill, and tall wheat in front. */
function fields(x: number, y: number, rnd: Rnd): string {
  let s = `<rect x="${f(x - 50)}" y="${f(y - 54)}" width="100" height="108" fill="#e9b93a"/>`
  const cols: [string, string, string][] = [
    ['#f7d768', '#d29a22', '#fff0ae'], ['#eab534', '#b97f14', '#ffe28a'], ['#f3c94b', '#c48b1a', '#ffeda0'], ['#dfa52a', '#a86f10', '#fbd873'],
  ]
  const shift = Math.floor(rnd() * 4)
  const mill = rnd() < 0.55
  const millX = x + (rnd() < 0.5 ? -1 : 1) * (28 + rnd() * 3)
  const ys = [-38, -20, 0, 20, 38]
  ys.forEach((oy, i) => {
    const [base, dark, lit] = cols[(i + shift) % 4]
    const c = crest(x, y + oy, 4 + rnd() * 5, (rnd() - 0.5) * 60, (rnd() - 0.5) * 14)
    // hedgerow and trees stand on the crest, behind the field
    let hedge = ''
    for (let hx = x - 48; hx < x + 48; hx += 3.5 + rnd() * 5) {
      if (rnd() < 0.6) hedge += `<circle cx="${f(hx)}" cy="${f(c.y(hx) - 0.6)}" r="${f(1.3 + rnd() * 1.3)}" fill="${['#4f7424', '#6d9132', '#3f611d'][Math.floor(rnd() * 3)]}"/>`
    }
    s += hedge
    if (i === 2 && mill) {
      const my = c.y(millX) + 3
      s += use('f-mill', millX, my, 0.9) + `<g transform="translate(${f(millX)} ${f(my - 13.5)}) rotate(${20 + Math.floor(rnd() * 50)}) scale(.8)"><use href="#f-sails"/></g>`
    } else if (i > 0 && i < 4 && rnd() < 0.7) {
      const tx = x + (rnd() < 0.5 ? -1 : 1) * (26 + rnd() * 12)
      s += use('f-oak2', tx, c.y(tx) + 1.5, 0.6 + rnd() * 0.2)
    }
    s += `<path d="${c.path(0)}V${f(y + 62)}H${f(x - 60)}Z" fill="${base}"/>`
    for (let k = 1; k < 9; k++) {
      s += `<path d="${c.path(k * (1.9 + k * 0.17))}" fill="none" stroke="${k % 2 ? dark : lit}" stroke-width="${k % 2 ? 0.9 : 0.7}" stroke-opacity="${k % 2 ? 0.5 : 0.6}"/>`
    }
    s += `<path d="${c.path(0.5)}" fill="none" stroke="${lit}" stroke-width="1.1" stroke-opacity=".9"/>`
  })
  // round bales, either side of the number
  for (const side of [-1, 1]) for (let k = 0; k < 2; k++) s += use('f-bale', x + side * (27 + rnd() * 10), y + (k ? 19 : 8) + rnd() * 5, 0.8 + rnd() * 0.25)
  // tall wheat along the front edge
  for (const row of [0, 1]) for (let wx = x - 46 + row * 1.7; wx < x + 46; wx += 3.4) {
    const by = y + 36 + row * 7 + (rnd() - 0.5) * 2 - Math.abs(wx - x) * 0.32 + (row ? 6 : 0)
    s += `<use href="#f-ear" transform="translate(${f(wx)} ${f(by + 9)}) rotate(${f((rnd() - 0.5) * 18)}) scale(${f2(0.9 + rnd() * 0.25)})"/>`
  }
  return s
}

/** Clay country: banded red ridges, a dug pit, a kiln and stacks of fired brick. */
function hills(x: number, y: number, rnd: Rnd): string {
  let s = `<rect x="${f(x - 50)}" y="${f(y - 54)}" width="100" height="108" fill="#d9683a"/>`
  const cols: [string, string][] = [['#ee8a58', '#b04a22'], ['#dd6b3b', '#9c3d1a'], ['#e67a48', '#a8431e'], ['#cf5b2f', '#8a3415']]
  const kilnX = x + (rnd() < 0.5 ? -1 : 1) * (27 + rnd() * 4)
  const ys = [-34, -16, 6, 27, 44]
  ys.forEach((oy, i) => {
    const [lit, dark] = cols[i % 4]
    const c = crest(x, y + oy, 6 + rnd() * 6, (i % 2 ? 1 : -1) * (14 + rnd() * 26), (rnd() - 0.5) * 16)
    if (i === 2) s += use('f-kiln', kilnX, c.y(kilnX) + 3, 1.1)
    if (i === 1 || i === 3) for (let k = 0; k < 3; k++) {
      const bx = x + (rnd() - 0.5) * 84
      s += `<circle cx="${f(bx)}" cy="${f(c.y(bx) - 0.5)}" r="${f(1.6 + rnd() * 1.4)}" fill="${rnd() < 0.5 ? '#6f8a35' : '#55702a'}"/>`
    }
    s += `<path d="${c.path(0)}V${f(y + 62)}H${f(x - 60)}Z" fill="${lit}"/>`
    // strata: wide soft bands, then thin dark seams
    s += `<path d="${c.path(8)}" fill="none" stroke="${dark}" stroke-width="7" stroke-opacity=".28"/><path d="${c.path(16)}" fill="none" stroke="${dark}" stroke-width="9" stroke-opacity=".42"/>`
    for (const k of [5, 11.5, 18]) s += `<path d="${c.path(k + rnd() * 2)}" fill="none" stroke="#7c2c10" stroke-opacity=".42" stroke-width=".7"/>`
    s += `<path d="${c.path(0.6)}" fill="none" stroke="#ffc39c" stroke-width="1.2" stroke-opacity=".85"/>`
  })
  const px = 2 * x - kilnX, py = y + 13
  s += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="11" ry="5.6" fill="#a5441f"/><ellipse cx="${f(px)}" cy="${f(py + 0.8)}" rx="9" ry="4.2" fill="#7a2b10"/><ellipse cx="${f(px)}" cy="${f(py + 1.8)}" rx="6.2" ry="2.5" fill="#4a1707"/>
    <path d="M${f(px - 11)} ${f(py)}a11 5.6 0 0 1 22 0" fill="none" stroke="#ffb98f" stroke-width=".9" opacity=".8"/>`
  s += use('f-bricks', x - 10 + rnd() * 4, y + 38, 1.05) + use('f-bricks', x + 11 + rnd() * 5, y + 36, 0.85)
  s += use('f-bricks', px + 2, y - 15, 0.8)
  return s
}

type V = { x: number; y: number }
const mixV = (a: V, b: V, t: number): V => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const pl = (p: V[]) => p.map((q) => `${f(q.x)},${f(q.y)}`).join(' ')

/** A jagged line from a to b, broken into n pieces. */
function jag(rnd: Rnd, a: V, b: V, n: number, amp: number): V[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = mixV(a, b, i / n)
    return i === 0 || i === n ? p : { x: p.x + (rnd() - 0.5) * amp, y: p.y + (rnd() - 0.5) * amp }
  })
}

/** One rocky peak: lit west face, shaded east face, a broken ridge between them, and snow. */
function peak(rnd: Rnd, px: number, py: number, w: number, h: number): string {
  const apex = { x: px + (rnd() - 0.5) * w * 0.3, y: py - h }
  const wl = { x: px - w, y: py }, wr = { x: px + w, y: py }, foot = { x: apex.x + w * (0.05 + rnd() * 0.25), y: py }
  const L = jag(rnd, apex, wl, 5, 4), R = jag(rnd, apex, wr, 5, 4), G = jag(rnd, apex, foot, 5, 5)
  let s = `<polygon points="${pl([...L, ...[...G].reverse()])}" fill="url(#g-rocklit)"/><polygon points="${pl([...R, ...[...G].reverse()])}" fill="url(#g-rockdark)"/>`
  // crags: darker gullies on the lit face, pale ribs on the shaded one
  for (let k = 1; k < 5; k++) {
    const a = mixV(L[k], G[k], 0.25 + rnd() * 0.3), b = { x: a.x - w * 0.12 + rnd() * 3, y: a.y + h * 0.24 }
    s += `<polygon points="${pl([a, { x: a.x + w * 0.13, y: a.y + h * 0.13 }, b])}" fill="#5d6a7a" opacity=".5"/>`
    const c = mixV(G[k], R[k], 0.3 + rnd() * 0.35), d = { x: c.x + w * 0.16, y: c.y + h * 0.24 }
    s += `<polygon points="${pl([c, { x: c.x - w * 0.05, y: c.y + h * 0.17 }, d])}" fill="#9aa8b8" opacity=".38"/>`
  }
  // snow, with a ragged lower edge
  const sl = mixV(L[2], L[1], 0.15), sg = G[2], sr = mixV(R[2], R[1], 0.3)
  const m = (a: V, b: V, t: number, dy: number) => { const q = mixV(a, b, t); return { x: q.x, y: q.y + dy } }
  const d = h * 0.09
  s += `<polygon points="${pl([apex, L[1], sl, m(sl, sg, 0.25, -d), m(sl, sg, 0.5, d), m(sl, sg, 0.75, -d), { x: sg.x, y: sg.y + d }, G[1]])}" fill="#fdfeff"/>
    <polygon points="${pl([apex, G[1], { x: sg.x, y: sg.y + d }, m(sg, sr, 0.3, -d * 1.2), m(sg, sr, 0.6, d * 0.8), sr, R[1]])}" fill="#b4c8df"/>`
  return s
}

/** High country: ranks of snowy peaks with mist between them, and pines and a mine at their feet. */
function mountains(x: number, y: number, rnd: Rnd): string {
  let s = `<rect x="${f(x - 50)}" y="${f(y - 54)}" width="100" height="108" fill="#a9bccd"/>`
  const j = (n: number) => (rnd() - 0.5) * n
  const ranks: { y: number; peaks: [number, number, number][] }[] = [
    { y: -8, peaks: [[-22, 22, 32], [22, 22, 30], [1, 25, 43]] },
    { y: 19, peaks: [[-4, 24, 24], [-36, 23, 37], [35, 24, 40]] },
    { y: 47, peaks: [[-22, 24, 28], [25, 24, 29], [2, 20, 20]] },
  ]
  for (const r of ranks) {
    for (const [ox, w, h] of r.peaks) s += peak(rnd, x + ox + j(5), y + r.y, w + j(4), h + j(5))
    s += `<rect x="${f(x - 50)}" y="${f(y + r.y - 13)}" width="100" height="13.4" fill="url(#g-mist)"/>`
    if (r.y < 40) s += `<rect x="${f(x - 50)}" y="${f(y + r.y)}" width="100" height="24" fill="#a9bccd"/>`
  }
  // the green foot of the range
  const c = crest(x, y + 45, 3, j(40), j(6))
  s += `<path d="${c.path(0)}V${f(y + 62)}H${f(x - 60)}Z" fill="#6f9a55"/><path d="${c.path(0.4)}" fill="none" stroke="#b5d58d" stroke-width="1" stroke-opacity=".7"/>`
  s += use('f-mine', x + j(10), y + 37.5, 0.95)
  const side = rnd() < 0.5 ? -1 : 1
  for (const [ox, oy, sc] of [[-27, 39, 0.55], [-21, 43, 0.62], [-14, 46, 0.5], [17, 45, 0.6], [24, 41, 0.5], [side * 40, 27, 0.5], [side * 36, 30, 0.6]]) {
    s += use(rnd() < 0.5 ? 'f-pine1' : 'f-pine2', x + ox + j(4), y + oy, sc)
  }
  return s
}

/** Sweeping dunes: each has a sunlit back and a shaded slip face under a curling ridge. */
function desert(x: number, y: number, rnd: Rnd): string {
  let s = `<rect x="${f(x - 50)}" y="${f(y - 54)}" width="100" height="108" fill="#f6e3ae"/>`
  const ys = [-34, -14, 8, 30]
  ys.forEach((oy, i) => {
    const flip = (i % 2 ? 1 : -1) * (rnd() < 0.85 ? 1 : -1)
    const X = (v: number) => f(x + flip * v), yy = y + oy + (rnd() - 0.5) * 5, h = 13 + rnd() * 6
    const ridge = `M${X(-60)} ${f(yy + 9)}C${X(-34)} ${f(yy + 5)} ${X(-24)} ${f(yy - h)} ${X(-4)} ${f(yy - h)}`
    s += `<path d="${ridge}C${X(16)} ${f(yy - h)} ${X(26)} ${f(yy + 6)} ${X(60)} ${f(yy + 4)}V${f(y + 62)}H${X(-60)}Z" fill="${i % 2 ? '#f3d998' : '#f8e4b0'}"/>
      <path d="M${X(-4)} ${f(yy - h)}C${X(16)} ${f(yy - h)} ${X(26)} ${f(yy + 6)} ${X(60)} ${f(yy + 4)}C${X(38)} ${f(yy + 15)} ${X(10)} ${f(yy + 16)} ${X(-10)} ${f(yy + 20)}C${X(8)} ${f(yy + 7)} ${X(7)} ${f(yy - 4)} ${X(-4)} ${f(yy - h)}Z" fill="url(#g-slip)"/>
      <path d="${ridge}" fill="none" stroke="#fffaf0" stroke-width="1.3" stroke-opacity=".9" stroke-linecap="round"/>`
    for (let k = 1; k < 5; k++) s += `<path d="M${X(-52 + k * 3)} ${f(yy + 9 + k * 3.4)}q${f(flip * 12)} ${f(-3 - k * 0.3)} ${f(flip * 24)} ${f(-6)}" fill="none" stroke="#cfa65a" stroke-opacity=".45" stroke-width=".7" stroke-linecap="round"/>`
  })
  const pts: [string, number, number, number][] = [['f-cactus', -24, -8, 1.15], ['f-cactus', 27, 24, 0.95], ['f-rock', -14, 0, 0.8], ['f-rock', 17, 35, 1], ['f-rock', 6, -26, 0.7]]
  const m = rnd() < 0.5 ? -1 : 1
  for (const [id, ox, oy, sc] of pts.sort((p, q) => p[2] - q[2])) s += use(id, x + m * ox + (rnd() - 0.5) * 8, y + oy + (rnd() - 0.5) * 6, sc)
  return s
}

/** Gold field: ochre ridges veined with ore, a panning stream, a mine, and nuggets that catch the light. */
function gold(x: number, y: number, rnd: Rnd): string {
  let s = `<rect x="${f(x - 50)}" y="${f(y - 54)}" width="100" height="108" fill="#d99f2b"/>`
  const cols: [string, string][] = [['#f0bd45', '#a86e12'], ['#dda130', '#8f5a0c'], ['#f6cb58', '#b67a18'], ['#d3952a', '#84520a']]
  const m = rnd() < 0.5 ? -1 : 1
  const ys = [-34, -14, 8, 30]
  ys.forEach((oy, i) => {
    const [lit, dark] = cols[i]
    const c = crest(x, y + oy, 6 + rnd() * 6, (i % 2 ? 1 : -1) * (12 + rnd() * 26), (rnd() - 0.5) * 18)
    s += `<path d="${c.path(0)}V${f(y + 62)}H${f(x - 60)}Z" fill="${lit}"/>
      <path d="${c.path(9)}" fill="none" stroke="${dark}" stroke-width="7" stroke-opacity=".25"/><path d="${c.path(17)}" fill="none" stroke="${dark}" stroke-width="9" stroke-opacity=".4"/>
      <path d="${c.path(6)}" fill="none" stroke="#fff3b0" stroke-width="1.4" stroke-opacity=".8" stroke-dasharray="7 4 2 9 12 6"/>
      <path d="${c.path(0.6)}" fill="none" stroke="#ffeeb0" stroke-width="1.2" stroke-opacity=".85"/>`
    if (i === 1) s += use('f-mine', x + m * 29, y + 3, 1.25)
  })
  const X = (v: number) => f(x - m * v)
  const stream = `M${X(48)} ${f(y - 14)}C${X(24)} ${f(y - 6)} ${X(42)} ${f(y + 14)} ${X(22)} ${f(y + 24)}S${X(6)} ${f(y + 36)} ${X(2)} ${f(y + 58)}`
  s += `<g fill="none" stroke-linecap="round"><path d="${stream}" stroke="#8a5d14" stroke-width="10" stroke-opacity=".6"/><path d="${stream}" stroke="#3f9fd6" stroke-width="7"/><path d="${stream}" stroke="#d2f0ff" stroke-width="1.5" stroke-dasharray="5 6" opacity=".85"/></g>`
  for (const p of ring(rnd, x, y, 9, [27, 40])) {
    const r = 2 + rnd() * 1.8
    s += `<g transform="translate(${f(p.x)} ${f(p.y)})"><path d="M${f(-r)} 0L0 ${f(-r * 0.9)}L${f(r)} ${f(-r * 0.2)}L${f(r * 0.6)} ${f(r * 0.7)}L${f(-r * 0.7)} ${f(r * 0.6)}Z" fill="#ffe25e" stroke="#7d5205" stroke-width=".6"/>
      <path d="M${f(-r * 0.6)} ${f(-r * 0.1)}L0 ${f(-r * 0.6)}" stroke="#fffce8" stroke-width=".8" stroke-linecap="round"/></g>`
  }
  return s
}

/** Lake: open water ringed by a reedy shore, with ripples and a leaping fish. */
function lake(x: number, y: number, rnd: Rnd): string {
  let s = `<rect x="${f(x - 50)}" y="${f(y - 54)}" width="100" height="108" fill="#86c653"/>${strokes(rnd, x, y, 60, ['#5f9e37', '#c8ef8f', '#74b545'], { len: [2.5, 5], w: [0.7, 1.1], op: [0.5, 0.85], angle: -Math.PI / 2, jitter: 0.7 })}
    <ellipse cx="${f(x)}" cy="${f(y + 2)}" rx="38" ry="34" fill="#e9d59a"/>
    <ellipse cx="${f(x)}" cy="${f(y + 3)}" rx="34" ry="30" fill="#2f86c4"/>
    <ellipse cx="${f(x - 6)}" cy="${f(y - 4)}" rx="24" ry="18" fill="#59aee0" opacity=".7"/>`
  for (let i = 0; i < 7; i++) {
    const px = x + (rnd() - 0.5) * 44, py = y + (rnd() - 0.5) * 40
    s += `<use href="#wave" transform="translate(${f(px)} ${f(py)}) scale(.7)" stroke="#e6f5ff" stroke-width="1.1" stroke-opacity=".6"/>`
  }
  for (const p of ring(rnd, x, y, 12, [34, 40])) {
    const h = 6 + rnd() * 6
    s += `<path d="M${f(p.x)} ${f(p.y)}q${f(-1 + rnd() * 2)} ${f(-h / 2)} ${f(-2 + rnd() * 4)} ${f(-h)}" stroke="#3f7d2a" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <ellipse cx="${f(p.x)}" cy="${f(p.y - h * 0.7)}" rx=".9" ry="2.2" fill="#7a4b22"/>`
  }
  s += fishIcon(x + 20, y - 18, 0.8)
  return s
}

const SCENES: Record<Resource, (x: number, y: number, rnd: Rnd) => string> = {
  forest, pasture, fields, hills, mountains, desert, gold, lake, sea: () => '',
}

/** A small leaping fish. */
export function fishIcon(x: number, y: number, sc = 1): string {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f2(sc)})">
    <path d="M-9 0C-5-6 4-6 7 0C4 6-5 6-9 0Z" fill="#e8f1f5" stroke="#35627a" stroke-width=".8"/>
    <path d="M7 0L12-4.5V4.5Z" fill="#c7dbe5" stroke="#35627a" stroke-width=".8" stroke-linejoin="round"/>
    <circle cx="-5" cy="-1" r=".9" fill="#1d2a33"/><path d="M-1-3.5Q1 0-1 3.5" stroke="#35627a" stroke-width=".6" fill="none"/></g>`
}

/** Landmarks drawn on top of a tile: castle, oasis, glassworks, quarry. */
export function landmarkArt(kind: 'castle' | 'oasis' | 'glassworks' | 'quarry', x: number, y: number): string {
  if (kind === 'castle') {
    const tower = (tx: number, w: number, top: number, base: number) => `
      <path d="M${tx - w} ${base}V${top}H${tx + w}V${base}Z" fill="url(#g-stone)" stroke="#4d4538" stroke-width=".7"/>
      <path d="M${tx - w - 1.6} ${top + 1}V${top - 3}H${tx + w + 1.6}V${top + 1}Z" fill="url(#g-stone)" stroke="#4d4538" stroke-width=".7"/>
      <path d="M${tx - w - 2.4} ${top - 3}L${tx} ${top - 3 - w * 2.5}L${tx + w + 2.4} ${top - 3}Q${tx} ${top - 0.6} ${tx - w - 2.4} ${top - 3}Z" fill="url(#g-roof)" stroke="#1d3247" stroke-width=".7" stroke-linejoin="round"/>
      <path d="M${tx - 1} ${top + 9}v-3.4a1 1 0 0 1 2 0v3.4Z" fill="#33291d"/>`
    const wall = (y0: number, y1: number, x0: number, x1: number) => {
      let d = `M${x0} ${y1}V${y0}`
      for (let q = x0; q < x1; q += 6) d += `H${q + 3}V${y0 + 3}H${Math.min(q + 6, x1)}V${q + 6 < x1 ? y0 : y0 + 3}`
      return `<path d="${d}V${y1}Z" fill="#c6baa5" stroke="#4d4538" stroke-width=".7" stroke-linejoin="round"/>`
    }
    let courses = ''
    for (let r = 0; r < 4; r++) for (let q = -21 + (r % 2) * 3; q < 20; q += 7) if (Math.abs(q + 2) > 8) courses += `M${q} ${12 + r * 4}h4`
    return `<g transform="translate(${f(x)} ${f(y + 1)})">
      <ellipse cx="0" cy="29" rx="37" ry="9" fill="#7da850"/><ellipse cx="3" cy="29" rx="33" ry="5" fill="#2e3d18" opacity=".35"/>
      ${tower(0, 6.5, -15, 20)}
      <path d="M0-34.2v-8" stroke="#33291d" stroke-width=".9"/><path d="M0-42.2q5-1.6 9 1-4 .6-9 4Z" fill="#c8372d"/>
      ${wall(6, 28, -23, 23)}<path d="${courses}" stroke="#8d816f" stroke-width=".7"/>
      ${tower(-24, 6, -2, 29)}${tower(24, 6, -2, 29)}
      <path d="M-6.5 28V17a6.5 6.5 0 0 1 13 0v11Z" fill="#6d5f4c" stroke="#4d4538" stroke-width=".7"/><path d="M-4.8 28V17.4a4.8 4.8 0 0 1 9.6 0V28Z" fill="#2a1b0e"/>
      <path d="M-2.4 28V13.4M0 28V12.8M2.4 28V13.4M-4.6 18H4.6M-4.6 22.5H4.6" stroke="#8a6a44" stroke-width=".7"/>
      <path d="M-4.6 28H4.6L8 35H-8Z" fill="#c9a873"/>
      ${use('f-oak2', -35, 32, 0.6)}${use('f-oak1', 35, 32, 0.55)}
    </g>`
  }
  if (kind === 'oasis') {
    return `<g transform="translate(${f(x)} ${f(y)})">
      <ellipse cx="0" cy="22" rx="30" ry="11" fill="#7fbf4a" opacity=".85"/>
      <ellipse cx="0" cy="22" rx="22" ry="7" fill="#2f86c4"/><ellipse cx="-4" cy="20" rx="12" ry="3" fill="#7cc7ea" opacity=".8"/>
      ${palm(-20, 22, 1)}${palm(18, 20, 0.85)}${palm(4, 12, 0.7)}
    </g>`
  }
  const icon = kind === 'glassworks'
    ? `<path d="M-6 6V-2l-2-5h16l-2 5v8Z" fill="#9ed8e8" stroke="#2b5566" stroke-width="1"/><path d="M-3-6v-4h6v4" fill="none" stroke="#2b5566" stroke-width="1"/><path d="M-3 0h2" stroke="#fff" stroke-width="1.2"/>`
    : `<path d="M-9 6L-4-4L2 1L5-6L10 6Z" fill="#9aa4ae" stroke="#3a424b" stroke-width="1" stroke-linejoin="round"/><path d="M-6 6l3-5M3 6l2-4" stroke="#3a424b" stroke-width=".8"/>`
  return `<g transform="translate(${f(x)} ${f(y - 34)}) scale(.9)"><circle r="12" fill="#f7eedb" stroke="#6b4a2a" stroke-width="2.4"/>${icon}</g>`
}

function palm(x: number, y: number, sc: number): string {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f2(sc)})">
    <path d="M0 0C1-10 -1-20 3-30" stroke="#7a4f27" stroke-width="3" fill="none" stroke-linecap="round"/>
    <g fill="#2f8f3d" stroke="#1d5e27" stroke-width=".6">
      <path d="M3-30C-6-36-14-32-18-26C-10-30-4-29 3-30Z"/><path d="M3-30C12-37 20-33 23-26C15-30 9-29 3-30Z"/>
      <path d="M3-30C-2-40 4-46 10-46C5-41 4-36 3-30Z"/><path d="M3-30C-8-29-12-22-12-16C-7-23-2-27 3-30Z"/>
      <path d="M3-30C12-28 16-21 15-15C11-22 7-26 3-30Z"/></g></g>`
}

/** Fog over an unexplored tile: soft cloud banks and a question mark. */
export function fogArt(x: number, y: number, rnd: Rnd): string {
  let s = ''
  for (let i = 0; i < 15; i++) {
    const px = x + (rnd() - 0.5) * 84, py = y - 44 + i * 6.2 + (rnd() - 0.5) * 8, r = 17 + rnd() * 14
    // a cool shadow under each puff gives the bank some depth
    s += `<ellipse cx="${f(px + 2)}" cy="${f(py + 6)}" rx="${f(r)}" ry="${f(r * 0.5)}" fill="#5f7589" opacity=".13"/><ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(r * 1.25)}" ry="${f(r * 0.72)}" fill="url(#g-puff)" opacity="${f2(0.5 + rnd() * 0.3)}"/>`
  }
  return s + `<text x="${f(x)}" y="${f(y + 9)}" text-anchor="middle" font-size="27" font-weight="700" fill="#4c6277" fill-opacity=".6" class="num">?</text>`
}

/** The painted landscape for one tile (to be clipped to the hex by the caller). */
export function paintTile(res: Resource, x: number, y: number, seed: number): string {
  return SCENES[res](x, y, hexRng(seed))
}

/** Small emblem for a 2:1 harbor's resource. */
const ICON: Record<Producing, [string, number, number]> = {
  forest: ['f-pine1', 0.42, 4.4],
  pasture: ['f-sheep', 0.55, 3.2],
  fields: ['f-sheaf', 0.55, 5],
  hills: ['f-bricks', 0.55, 2.6],
  mountains: ['f-peakicon', 0.62, 3.4],
}

/** A small picture of a resource, centered on (x, y) and about 2r across, for 2:1 harbor badges. */
export function resourceIcon(kind: Producing, x: number, y: number, r: number): string {
  const [id, sc, dy] = ICON[kind]
  return use(id, x, y + (dy * r) / 6.5, (sc * r) / 6.5)
}
