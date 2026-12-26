import { loadImage, SPRITE, spriteUrl } from './sprites'
import { TOKEN_R, tokenSvg, type Piece, type Rendered } from './render'

/*
 * Dealing a board. The old tiles are swept off, then the new ones are tossed in from the edge of the table in
 * a spiral: each one flies on an arc, tilts level, lands with some weight (a squash, a puff of sand, a nudge
 * to its neighbors), and its number token flips down on top.
 *
 * It all runs on one canvas over the board, so a phone only copies a few dozen small pictures per frame.
 * When it ends, the canvas clears and the identical SVG underneath takes over.
 */

const SWEEP = 300 // old tiles leaving
const FLY = 470 // one tile's flight
const SETTLE = 260 // squash after landing
const FLIP = 330 // one token's flip
const SPREAD = 620 // first to last tile leaving the hand

const clamp = (t: number) => Math.min(1, Math.max(0, t))
const outCubic = (t: number) => 1 - (1 - t) ** 3
const inQuad = (t: number) => t * t
/** repeatable 0..1 noise, so a tile keeps the same spin through its whole flight */
const rand = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

interface Actor extends Piece { img: HTMLImageElement | null; token: HTMLImageElement | null; at: number; hit: number; index: number }
/** Where a tile is right now: ground position, height above the table, spin and squash. */
interface Pose { x: number; y: number; z: number; rot: number; sx: number; sy: number; alpha: number }

const tokenImage = (n: number) => loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(tokenSvg(n)))

/** Outside in, clockwise: how the tiles are laid out at the table. */
function spiral(pieces: Piece[]): number[] {
  const cx = pieces.reduce((s, p) => s + p.x, 0) / pieces.length, cy = pieces.reduce((s, p) => s + p.y, 0) / pieces.length
  const key = (p: Piece) => {
    const ring = Math.round(Math.hypot(p.x - cx, p.y - cy) / 82)
    return -ring * 10 + (Math.atan2(p.y - cy, p.x - cx) + Math.PI) / (2 * Math.PI)
  }
  const order = pieces.map((_, i) => i).sort((a, b) => key(pieces[a]) - key(pieces[b]))
  const rank: number[] = []
  order.forEach((i, k) => (rank[i] = k))
  return rank
}

export class Dealer {
  private raf = 0
  private canvas = document.createElement('canvas')
  private resting: Actor[] = [] // what is lying on the table, to be swept off by the next deal
  private turn = 0

  private layer: HTMLElement

  constructor(layer: HTMLElement) { this.layer = layer; this.canvas.className = 'deal' }

  /** Load everything a board needs. */
  private async cast(r: Rendered): Promise<Actor[]> {
    const rank = spiral(r.pieces)
    const n = Math.max(1, r.pieces.length - 1)
    return Promise.all(r.pieces.map(async (p, i) => {
      const [img, token] = await Promise.all([loadImage(spriteUrl(p.sprite)), p.number == null ? null : tokenImage(p.number)])
      return { ...p, img, token, at: (rank[i] / n) * Math.min(SPREAD, n * 38), hit: 0, index: i }
    }))
  }

  /** The board changed without a deal: remember it for the next sweep. */
  async rest(r: Rendered) {
    this.stop()
    const turn = this.turn
    const cast = await this.cast(r)
    if (turn === this.turn) this.resting = cast
  }

  private stop() {
    this.turn++
    cancelAnimationFrame(this.raf)
    this.canvas.remove()
    this.layer.querySelector('svg')?.classList.remove('dealing')
  }

  /** dir: which way the old board is swept (-1 left, 1 right); the new one comes in from the other side. */
  async deal(r: Rendered, svg: SVGSVGElement, dir: -1 | 1, sweep: boolean): Promise<void> {
    this.stop()
    const turn = this.turn
    svg.classList.add('dealing')
    const old = sweep ? this.resting : []
    const cast = await this.cast(r)
    if (turn !== this.turn) return
    this.resting = cast

    // match the canvas to where the SVG's drawing actually sits
    const [vx, vy, vw, vh] = r.viewBox
    const w = svg.clientWidth || svg.getBoundingClientRect().width, h = svg.clientHeight || svg.getBoundingClientRect().height
    const scale = Math.min(w / vw, h / vh)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const c = this.canvas
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr)
    c.style.width = `${w}px`; c.style.height = `${h}px`
    c.style.left = `${svg.parentElement!.clientWidth / 2 - w / 2}px`
    const g = c.getContext('2d')!
    const k = scale * dpr
    const ox = ((w - vw * scale) / 2) * dpr - vx * k, oy = ((h - vh * scale) / 2) * dpr - vy * k
    this.layer.append(c)

    const start = old.length ? SWEEP * 0.62 : 60
    for (const a of cast) { a.at += start; a.hit = a.at + FLY }
    const tokenAt = (a: Actor) => a.hit + 70
    const end = Math.max(...cast.map((a) => (a.token ? tokenAt(a) + FLIP + 120 : a.hit + SETTLE)))
    const hand = { x: vx + vw / 2 - dir * vw * 0.42, y: vy + vh + 60 }
    const near = cast.map((a) => cast.filter((o) => o !== a && Math.hypot(o.x - a.x, o.y - a.y) < 95))

    // one soft round shadow, reused for every tile in the air
    const blob = document.createElement('canvas')
    blob.width = blob.height = 128
    const bg = blob.getContext('2d')!
    const fade = bg.createRadialGradient(64, 64, 18, 64, 64, 64)
    fade.addColorStop(0, 'rgba(24,18,10,1)'); fade.addColorStop(0.55, 'rgba(24,18,10,.55)'); fade.addColorStop(1, 'rgba(24,18,10,0)')
    bg.fillStyle = fade; bg.fillRect(0, 0, 128, 128)

    const place = (p: Pose, base: number, squash = 1) =>
      g.setTransform(k * Math.cos(p.rot) * p.sx, k * Math.sin(p.rot) * p.sx, -k * Math.sin(p.rot) * p.sy * squash, k * Math.cos(p.rot) * p.sy * squash, ox + p.x * k, oy + (p.y - p.z + base) * k)
    const shadow = (p: Pose) => {
      if (p.z < 1) return
      const s = 1 + p.z / 300
      g.setTransform(k * s, 0, 0, k * s, ox + (p.x + p.z * 0.16) * k, oy + (p.y + p.z * 0.12 + 4) * k)
      g.globalAlpha = p.alpha * 0.55 * (1 - Math.min(0.6, p.z / 170))
      g.drawImage(blob, -62, -62, 124, 124)
    }
    const tile = (a: Actor, p: Pose) => {
      if (!a.img) return
      g.globalAlpha = p.alpha
      place(p, 0)
      g.drawImage(a.img, -SPRITE.cx, -SPRITE.cy, SPRITE.w, SPRITE.h)
    }
    const token = (a: Actor, x: number, y: number, z: number, flip: number, alpha = 1, s = 1) => {
      if (!a.token) return
      const gs = 1 + z / 90
      g.setTransform(k * gs, 0, 0, k * gs, ox + (x + 2 + z * 0.25) * k, oy + (y + 5 + z * 0.2) * k)
      g.globalAlpha = alpha * 0.36 * (1 - Math.min(0.7, z / 90)); g.fillStyle = '#1a0f05'
      g.beginPath(); g.ellipse(0, 0, 19.5, 18.5, 0, 0, 7); g.fill()
      g.globalAlpha = alpha
      const c = Math.cos(flip)
      g.setTransform(k * s, 0, 0, k * s * Math.max(0.09, Math.abs(c)), ox + x * k, oy + (y - z) * k)
      if (c >= 0) g.drawImage(a.token, -22, -22, 44, 44)
      else { // its blank back
        g.fillStyle = '#a98a57'; g.beginPath(); g.arc(0, 0, TOKEN_R, 0, 7); g.fill()
        g.fillStyle = '#e8d6ae'; g.beginPath(); g.arc(0, 0, TOKEN_R - 1.6, 0, 7); g.fill()
      }
    }

    const flight = (a: Actor, t: number): Pose => {
      const u = clamp((t - a.at) / FLY)
      const go = outCubic(u)
      const side = rand(a.hex + turn) - 0.5
      // rises quickly out of the hand, hangs for a moment, then drops hard
      const z = u < 0.55 ? 40 + 62 * outCubic(u / 0.55) : 102 * (1 - inQuad((u - 0.55) / 0.45))
      let sx = 1, sy = 1, lift = 0
      if (t > a.hit) {
        const s = (t - a.hit) / SETTLE
        const spring = Math.exp(-4.2 * s) * Math.cos(s * 9.5)
        sx = 1 + 0.045 * spring; sy = 1 - 0.075 * spring
        // hop a little when a neighbor lands
        for (const o of near[a.index]) {
          const d = (t - o.hit) / 170
          if (o.hit > a.hit && d > 0 && d < 1) lift += 3.2 * Math.sin(Math.PI * d) * (1 - d)
        }
      }
      return {
        x: hand.x + (a.x - hand.x) * go + side * 46 * Math.sin(Math.PI * u),
        y: hand.y + (a.y - hand.y) * go,
        z: t > a.hit ? lift : z, rot: (1 - go) * (side * 2.6 - dir * 0.5), sx, sy, alpha: clamp(u * 7),
      }
    }

    const oldSpan = old.length ? [Math.min(...old.map((a) => a.x)), Math.max(...old.map((a) => a.x))] : [0, 1]
    let t0 = 0

    const frame = (now: number) => {
      if (turn !== this.turn) return
      t0 ||= now
      const t = now - t0
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, c.width, c.height)

      // the old board goes: the side it is swept toward leaves first
      if (t < SWEEP + 170) for (const a of old) {
        const f = (a.x - oldSpan[0]) / (oldSpan[1] - oldSpan[0] || 1)
        const u = clamp((t - (dir > 0 ? 1 - f : f) * 150) / SWEEP)
        if (u >= 1) continue
        const e = u * u * u * 0.75 + u * 0.25 * u
        const p: Pose = { x: a.x + dir * vw * 0.62 * e, y: a.y + 26 * e, z: 34 * Math.sin((Math.PI / 2) * Math.min(1, u * 1.7)), rot: dir * (0.25 + rand(a.hex) * 0.7) * e, sx: 1, sy: 1, alpha: 1 - clamp((u - 0.55) / 0.45) }
        shadow(p); tile(a, p); token(a, p.x, p.y, p.z, 0, p.alpha)
      }

      const down: [Actor, Pose][] = [], up: [Actor, Pose][] = []
      for (const a of cast) if (t >= a.at) (t > a.hit ? down : up).push([a, flight(a, t)])
      down.sort((p, q) => p[0].y - q[0].y || p[0].x - q[0].x)
      up.sort((p, q) => q[0].at - p[0].at)

      for (const [a, p] of down) tile(a, p)
      // sand kicked out from under each landing
      for (const [a] of down) {
        const u = (t - a.hit) / 380
        if (u >= 1) continue
        g.fillStyle = '#f3e2b8'
        for (let i = 0; i < 9; i++) {
          const an = (i / 9) * Math.PI * 2 + rand(a.hex * 9 + i), d = 42 + 24 * outCubic(u) * (0.6 + rand(a.hex + i * 3) * 0.7)
          g.globalAlpha = 0.6 * (1 - u) ** 1.5
          g.setTransform(k, 0, 0, k, ox + (a.x + Math.cos(an) * d) * k, oy + (a.y + Math.sin(an) * d * 0.95 - 7 * Math.sin(Math.PI * u)) * k)
          g.beginPath(); g.arc(0, 0, (2 + rand(i + a.hex * 5) * 3.6) * (0.6 + u), 0, 7); g.fill()
        }
      }
      for (const [a, p] of down) {
        const u = clamp((t - tokenAt(a)) / FLIP)
        if (u <= 0) continue
        const past = (t - tokenAt(a) - FLIP) / 120
        const s = past > 0 && past < 1 ? 1 + 0.07 * Math.sin(Math.PI * past) : 1
        token(a, p.x, p.y - p.z, 58 * (1 - inQuad(u)) * (u < 1 ? 1 : 0), Math.PI * 3 * (1 - outCubic(u)), clamp(u * 6), s)
      }
      for (const [, p] of up) shadow(p)
      for (const [a, p] of up) tile(a, p)
      g.globalAlpha = 1

      if (t < end) this.raf = requestAnimationFrame(frame)
      else {
        svg.classList.remove('dealing')
        // one more frame, so the SVG has painted before the canvas goes
        this.raf = requestAnimationFrame(() => requestAnimationFrame(() => { if (turn === this.turn) this.canvas.remove() }))
      }
    }
    this.raf = requestAnimationFrame(frame)
  }
}
