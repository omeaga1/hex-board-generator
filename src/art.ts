import type { Producing, Resource } from './engine/types'

/*
 * Original hand-painted tile art. Everything is drawn from code: a painted base, loose brush strokes,
 * and small illustrated landscape pieces (trees, sheep, windmills, kilns, peaks, dunes) packed so each
 * tile reads like a little painted landscape. Colors follow the familiar table conventions.
 */

export type Rnd = () => number

const f = (n: number) => n.toFixed(1)
const f2 = (n: number) => n.toFixed(2)
const S3 = Math.sqrt(3)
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

/** Is (dx, dy) inside a pointy-top hex of circumradius r centered at the origin? */
const inHex = (dx: number, dy: number, r: number) => Math.abs(dx) <= (r * S3) / 2 && Math.abs(dy) <= r - Math.abs(dx) / S3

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

  <g id="f-stook">
    <ellipse cx="2" cy="0" rx="5.5" ry="1.6" fill="#7a5a10" opacity=".35"/>
    <path d="M-4.5 0-1-11.5H1L4.5 0Z" fill="#dca027"/>
    <path d="M-4.5 0-1-11.5H0L-.6 0Z" fill="#f7d877"/>
    <path d="M-3.6-5.2H3.6" stroke="#93640f" stroke-width="1.1"/>
    <g fill="#f2c443" stroke="#b07d16" stroke-width=".3">
      <ellipse cx="-1.8" cy="-12.6" rx="1.3" ry="2.2" transform="rotate(-25 -1.8 -12.6)"/>
      <ellipse cx="1.8" cy="-12.6" rx="1.3" ry="2.2" transform="rotate(25 1.8 -12.6)"/>
      <ellipse cx="0" cy="-14" rx="1.2" ry="2.3"/>
    </g>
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
    <rect x="2.6" y="-15.5" width="2.6" height="7" fill="#8b3a1c"/>
    <path d="M-7 0Q-7-11 0-11Q7-11 7 0Z" fill="#bd5a30"/>
    <path d="M0-11Q7-11 7 0H1.5Z" fill="#8b3a1c"/>
    <path d="M-6.3-3H6.3M-5.2-6.5H5.2M-3-9.4H3" stroke="#6e260f" stroke-opacity=".5" stroke-width=".5"/>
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

/** A sloped mound or dune: lit left flank, shaded right flank. */
function mound(mx: number, my: number, w: number, h: number, lit: string, shade: string, rim: string): string {
  const top = `M${f(mx - w)} ${f(my)}Q${f(mx - w * 0.5)} ${f(my - h * 1.3)} ${f(mx - w * 0.05)} ${f(my - h)}`
  return `<path d="${top}Q${f(mx + w * 0.6)} ${f(my - h * 1.1)} ${f(mx + w)} ${f(my)}Z" fill="${lit}"/>
    <path d="M${f(mx - w * 0.05)} ${f(my - h)}Q${f(mx + w * 0.6)} ${f(my - h * 1.1)} ${f(mx + w)} ${f(my)}L${f(mx + w * 0.12)} ${f(my)}Q${f(mx + w * 0.1)} ${f(my - h * 0.5)} ${f(mx - w * 0.05)} ${f(my - h)}Z" fill="${shade}"/>
    <path d="${top}" fill="none" stroke="${rim}" stroke-width="1.1" stroke-opacity=".8" stroke-linecap="round"/>`
}

/* ---------------------------------- the six terrains ---------------------------------- */

function forest(x: number, y: number, rnd: Rnd): string {
  let s = strokes(rnd, x, y, 50, ['#153f1f', '#2a7a3b', '#3f9a4e', '#1f6430'], { len: [6, 14], w: [2.5, 5], op: [0.3, 0.55] })
  const trees: { x: number; y: number; k: number; sc: number }[] = []
  for (let r = -6; r <= 6; r++) for (let c = -6; c <= 6; c++) {
    const dx = c * 9.6 + (r & 1 ? 4.8 : 0) + (rnd() - 0.5) * 4
    const dy = r * 8.6 + (rnd() - 0.5) * 3
    if (!inHex(dx, dy - 8, 58) || rnd() < 0.08) continue
    trees.push({ x: x + dx, y: y + dy + 8, k: rnd(), sc: 0.85 + rnd() * 0.35 })
  }
  trees.sort((p, q) => p.y - q.y)
  for (const t of trees) {
    const id = t.k < 0.2 ? 'f-oak1' : t.k < 0.32 ? 'f-oak2' : t.k < 0.68 ? 'f-pine1' : 'f-pine2'
    s += use(id, t.x, t.y, t.sc)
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
  const items = ring(rnd, x, y, 6, [24, 36]).map((p, i) => ({ ...p, i }))
  items.sort((p, q) => p.y - q.y)
  for (const p of items) {
    if (p.i === 5) s += use(rnd() < 0.5 ? 'f-oak1' : 'f-oak2', p.x, p.y + 6, 1.1)
    else s += use('f-sheep', p.x, p.y + 5, (rnd() < 0.5 ? -1 : 1) * (0.9 + rnd() * 0.25), 0.9 + rnd() * 0.2)
  }
  return s
}

function fields(x: number, y: number, rnd: Rnd): string {
  const ang = -30 + rnd() * 24
  const cols = ['#f6cf4f', '#e8b02b', '#f9dc7a', '#dca627', '#c8c457']
  let s = `<g transform="rotate(${f(ang)} ${f(x)} ${f(y)})">`
  let hedges = ''
  for (let yy = y - 80; yy < y + 80;) {
    const w = 15 + rnd() * 14
    const col = rnd() < 0.12 ? cols[4] : cols[Math.floor(rnd() * 4)]
    s += `<rect x="${f(x - 80)}" y="${f(yy)}" width="160" height="${f(w + 0.5)}" fill="${col}"/><rect x="${f(x - 80)}" y="${f(yy)}" width="160" height="${f(w)}" fill="url(#rows-${rnd() < 0.5 ? 'h' : 'v'})"/>`
    hedges += `<path d="M${f(x - 80)} ${f(yy)}H${f(x + 80)}" stroke="#6f7d22" stroke-width="1.3" stroke-opacity=".75"/>`
    for (let hx = x - 78; hx < x + 80; hx += 6 + rnd() * 8) {
      if (rnd() < 0.55) hedges += `<circle cx="${f(hx)}" cy="${f(yy)}" r="${f(1.4 + rnd() * 1.2)}" fill="${rnd() < 0.5 ? '#5d7a22' : '#7f9a2e'}"/>`
    }
    yy += w
  }
  s += hedges + '</g>'
  const pts = ring(rnd, x, y, 7, [24, 37]).map((p, i) => ({ ...p, i }))
  pts.sort((p, q) => p.y - q.y)
  const mill = rnd() < 0.65 ? Math.floor(rnd() * 7) : -1
  for (const p of pts) {
    if (p.i === mill) s += use('f-mill', p.x, p.y + 8) + `<g transform="translate(${f(p.x)} ${f(p.y - 8)}) rotate(${Math.floor(rnd() * 90)})"><use href="#f-sails"/></g>`
    else s += use('f-stook', p.x, p.y + 6, 0.85 + rnd() * 0.3)
  }
  return s
}

function hills(x: number, y: number, rnd: Rnd): string {
  let s = strokes(rnd, x, y, 40, ['#b9481f', '#f29a6b', '#c95a2e'], { len: [5, 12], w: [2, 4], op: [0.3, 0.5], angle: 0, jitter: 0.6 })
  const mounds: [number, number][] = [[-22, -20], [22, -12], [-30, 22], [4, 40], [30, 30]]
  for (const [mx, my] of mounds) {
    const w = 20 + rnd() * 10, h = 13 + rnd() * 7
    const cx = x + mx + (rnd() - 0.5) * 6, cy = y + my + (rnd() - 0.5) * 4
    s += mound(cx, cy, w, h, '#ea7a4b', '#9e3a19', '#ffb48a')
    for (const t of [0.35, 0.65]) {
      s += `<path d="M${f(cx - w * (1 - t) * 0.85)} ${f(cy - h * t * 0.9)}Q${f(cx)} ${f(cy - h * (t + 0.35))} ${f(cx + w * (1 - t) * 0.9)} ${f(cy - h * t * 0.8)}" fill="none" stroke="#8a3315" stroke-opacity=".4" stroke-width=".8"/>`
    }
  }
  const pts = ring(rnd, x, y, 5, [25, 34]).map((p, i) => ({ ...p, i }))
  pts.sort((p, q) => p.y - q.y)
  for (const p of pts) {
    if (p.i === 0) s += `<ellipse cx="${f(p.x)}" cy="${f(p.y)}" rx="10" ry="5" fill="#8a3216"/><ellipse cx="${f(p.x)}" cy="${f(p.y + 0.6)}" rx="7.4" ry="3.4" fill="#5c1f0c"/><ellipse cx="${f(p.x - 2)}" cy="${f(p.y)}" rx="3.2" ry="1.1" fill="#d4875f" opacity=".55"/><path d="M${f(p.x - 10)} ${f(p.y)}a10 5 0 0 1 20 0" fill="none" stroke="#f6a57c" stroke-width=".8" opacity=".8"/>`
    else if (p.i === 2) s += use('f-kiln', p.x, p.y + 6)
    else s += use('f-bricks', p.x, p.y + 4, 0.8 + rnd() * 0.25)
  }
  return s
}

function mountains(x: number, y: number, rnd: Rnd): string {
  let s = strokes(rnd, x, y, 30, ['#4f5966', '#c3cbd4', '#707b88'], { len: [4, 10], w: [1.5, 3], op: [0.3, 0.5] })
  const peaks: [number, number, number, number][] = [
    [-26, -8, 24, 38], [20, -14, 30, 48], [-4, -26, 18, 26], [-34, 34, 20, 30], [30, 40, 22, 32], [2, 52, 18, 22],
  ]
  peaks.sort((p, q) => p[1] - q[1])
  const front: { x: number; y: number }[] = []
  for (const [ox, oy, w0, h0] of peaks) {
    const px = x + ox + (rnd() - 0.5) * 4, py = y + oy, w = w0 * (0.9 + rnd() * 0.2), h = h0 * (0.9 + rnd() * 0.2)
    const ax = px + (rnd() - 0.5) * w * 0.3, ay = py - h
    const jl = { x: px - w * 0.5, y: py - h * 0.5 + (rnd() - 0.5) * 6 }
    const jr = { x: px + w * 0.5, y: py - h * 0.48 + (rnd() - 0.5) * 6 }
    const rb = { x: ax + w * 0.12 + (rnd() - 0.5) * 4, y: py }
    const P = (pts: { x: number; y: number }[]) => pts.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')
    const apex = { x: ax, y: ay }
    const mix = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    s += `<polygon points="${P([{ x: px - w, y: py }, jl, apex, rb])}" fill="#d3dae2"/>
      <polygon points="${P([apex, jr, { x: px + w, y: py }, rb])}" fill="#5f6a78"/>
      <path d="M${f(ax)} ${f(ay)}L${f(rb.x)} ${f(rb.y)}" stroke="#5a6470" stroke-opacity=".5" stroke-width=".7"/>`
    for (let k = 0; k < 4; k++) {
      const t = 0.3 + rnd() * 0.5, a = mix(apex, jr, t * 0.6), b = mix(rb, { x: px + w, y: py }, t)
      s += `<path d="M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y - 2)}" stroke="#5f6976" stroke-opacity=".45" stroke-width=".7"/>`
    }
    const L = mix(apex, jl, 0.55), R = mix(apex, jr, 0.55), G = mix(apex, rb, 0.45)
    const m1 = { x: (L.x + G.x) / 2, y: Math.max(L.y, G.y) - 3.5 }, m2 = { x: (G.x + R.x) / 2, y: Math.max(G.y, R.y) - 3 }
    s += `<polygon points="${P([apex, L, { x: L.x + 2, y: L.y + 2.5 }, m1, G])}" fill="#fbfcfd"/>
      <polygon points="${P([apex, G, m2, { x: R.x - 1.5, y: R.y + 2 }, R])}" fill="#c4d0de"/>
      <polygon points="${P([{ x: px - w, y: py }, jl, apex, jr, { x: px + w, y: py }])}" fill="none" stroke="#3b434e" stroke-opacity=".55" stroke-width=".7" stroke-linejoin="round"/>`
    if (oy > 20) front.push({ x: px, y: py })
  }
  if (front.length) {
    const m = front[Math.floor(rnd() * front.length)]
    s += use('f-mine', m.x - 3, m.y - 1)
  }
  for (const p of ring(rnd, x, y, 3, [26, 36]).sort((p, q) => p.y - q.y)) s += use('f-boulder', p.x, p.y, 0.9 + rnd() * 0.4)
  return s
}

function desert(x: number, y: number, rnd: Rnd): string {
  let s = ''
  for (let i = 0; i < 24; i++) {
    const yy = y - 58 + i * 5 + (rnd() - 0.5) * 2
    const a = 1.5 + rnd() * 2
    s += `<path d="M${f(x - 62)} ${f(yy)}q7.5 ${f(-a)} 15 0t15 0 15 0 15 0 15 0 15 0 15 0 15 0" fill="none" stroke="${i % 2 ? '#d5b36c' : '#fff4d6'}" stroke-opacity="${i % 2 ? 0.45 : 0.5}" stroke-width=".7"/>`
  }
  const dunes: [number, number, number, number][] = [[-22, -22, 28, 12], [24, -2, 26, 11], [-12, 36, 32, 12], [28, 44, 18, 8]]
  for (const [dx, dy, w, h] of dunes) s += mound(x + dx + (rnd() - 0.5) * 6, y + dy, w, h, '#fbf0d0', '#d9b56d', '#fffaf0')
  const pts = ring(rnd, x, y, 5, [24, 36]).map((p, i) => ({ ...p, i }))
  pts.sort((p, q) => p.y - q.y)
  for (const p of pts) s += p.i < 2 ? use('f-cactus', p.x, p.y + 6, 0.9 + rnd() * 0.3) : use('f-rock', p.x, p.y + 3, 0.8 + rnd() * 0.5)
  return s
}

/** Gold field: ochre rock with a stream panning down past glinting nuggets and a mine entrance. */
function gold(x: number, y: number, rnd: Rnd): string {
  let s = strokes(rnd, x, y, 26, ['#fff0a8', '#b8860f', '#f4c64a'], { len: [8, 18], w: [1.2, 2.6], op: [0.25, 0.5] })
  const rocks: [number, number, number, number][] = [[-26, -14, 24, 22], [22, -22, 26, 26], [-30, 30, 20, 16], [28, 30, 22, 18]]
  for (const [dx, dy, w, h] of rocks) s += mound(x + dx + (rnd() - 0.5) * 4, y + dy, w, h, '#f2c757', '#9c6b12', '#fff1b0')
  // the stream
  const sx = x - 40, sy = y - 44
  s += `<path d="M${f(sx)} ${f(sy)}C${f(x - 4)} ${f(y - 30)} ${f(x - 30)} ${f(y + 2)} ${f(x + 2)} ${f(y + 22)}S${f(x + 30)} ${f(y + 38)} ${f(x + 44)} ${f(y + 58)}" fill="none" stroke="#2f86c4" stroke-width="7" stroke-linecap="round"/>
    <path d="M${f(sx)} ${f(sy)}C${f(x - 4)} ${f(y - 30)} ${f(x - 30)} ${f(y + 2)} ${f(x + 2)} ${f(y + 22)}S${f(x + 30)} ${f(y + 38)} ${f(x + 44)} ${f(y + 58)}" fill="none" stroke="#bfe6ff" stroke-width="1.6" stroke-dasharray="4 6" stroke-linecap="round" opacity=".8"/>`
  s += use('f-mine', x + 18, y - 6)
  for (const p of ring(rnd, x, y, 9, [24, 40])) {
    const r = 1.6 + rnd() * 1.8
    s += `<g transform="translate(${f(p.x)} ${f(p.y)})"><path d="M${f(-r)} 0L0 ${f(-r * 0.8)}L${f(r)} ${f(-r * 0.2)}L${f(r * 0.6)} ${f(r * 0.7)}L${f(-r * 0.7)} ${f(r * 0.6)}Z" fill="#ffd84a" stroke="#8a5d07" stroke-width=".5"/>
      <path d="M-.8-2.8v-1.6M-1.6-3.6h1.6" stroke="#fffbe6" stroke-width=".6" opacity=".9"/></g>`
  }
  return s
}

/** Lake: open water ringed by a reedy shore, with ripples and a leaping fish. */
function lake(x: number, y: number, rnd: Rnd): string {
  let s = `<ellipse cx="${f(x)}" cy="${f(y + 2)}" rx="44" ry="40" fill="#6dbb3e" opacity=".55"/>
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
    return `<g transform="translate(${f(x)} ${f(y - 4)})">
      <ellipse cx="0" cy="28" rx="34" ry="6" fill="#000" opacity=".2"/>
      <path d="M-30 28V2h6v-6h5v6h6v-6h5v6h6v-6h5v6h6v-6h5v6h6v26Z" fill="#c9bfae" stroke="#4d4538" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M-34 28V-14h4v-5h4v5h4v-5h4v5h4V28Z" fill="#d8cfbf" stroke="#4d4538" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M14 28V-14h4v-5h4v5h4v-5h4v5h4V28Z" fill="#b5ab99" stroke="#4d4538" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M-7 28V14a7 7 0 0 1 14 0v14Z" fill="#4a3320" stroke="#2c1d10" stroke-width="1"/>
      <path d="M-24-8v6M24-8v6" stroke="#4d4538" stroke-width="1.6"/>
      <path d="M-24-19v-12" stroke="#4d4538" stroke-width="1"/><path d="M-24-31l9 3-9 3Z" fill="#c0392b"/>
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
  for (let i = 0; i < 7; i++) {
    const px = x + (rnd() - 0.5) * 70, py = y + (rnd() - 0.5) * 70
    s += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(16 + rnd() * 16)}" ry="${f(7 + rnd() * 6)}" fill="#fff" opacity="${f2(0.18 + rnd() * 0.2)}"/>`
  }
  return s + `<text x="${f(x)}" y="${f(y + 9)}" text-anchor="middle" font-size="26" font-weight="700" fill="#eef3f7" fill-opacity=".85" class="num">?</text>`
}

/** The painted landscape for one tile (to be clipped to the hex by the caller). */
export function paintTile(res: Resource, x: number, y: number, seed: number): string {
  return SCENES[res](x, y, hexRng(seed))
}

/** Small emblem for a 2:1 harbor's resource. */
const ICON: Record<Producing, [string, number, number]> = {
  forest: ['f-pine1', 0.42, 4.4],
  pasture: ['f-sheep', 0.55, 3.2],
  fields: ['f-stook', 0.5, 3.8],
  hills: ['f-bricks', 0.55, 2.6],
  mountains: ['f-peakicon', 0.62, 3.4],
}

/** A small picture of a resource, centered on (x, y) and about 2r across, for 2:1 harbor badges. */
export function resourceIcon(kind: Producing, x: number, y: number, r: number): string {
  const [id, sc, dy] = ICON[kind]
  return use(id, x, y + (dy * r) / 6.5, (sc * r) / 6.5)
}
