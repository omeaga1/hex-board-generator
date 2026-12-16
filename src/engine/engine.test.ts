import { describe, expect, it } from 'vitest'
import { generate, HARBOR_SET, NUMBER_SET, TILE_SET } from './generate'
import { getLayout } from './layout'
import { intersectionPips, resourceSpread } from './score'
import { DEFAULT_OPTIONS, type BoardSize, type Options } from './types'

const sizes: BoardSize[] = ['3-4', '5-6']
const opts = (o: Partial<Options>): Options => ({ ...DEFAULT_OPTIONS, ...o })
const sorted = <T,>(a: T[]) => [...a].sort()

describe('layouts', () => {
  it('has the right hex counts', () => {
    expect(getLayout('3-4').hexes.length).toBe(19)
    expect(getLayout('5-6').hexes.length).toBe(30)
  })
  it('center hex of the 3-4 board has six neighbors', () => {
    expect(getLayout('3-4').hexes[9].neighbors.length).toBe(6)
  })
  it('component sets match hex counts', () => {
    for (const s of sizes) {
      const deserts = TILE_SET[s].filter((r) => r === 'desert').length
      expect(TILE_SET[s].length).toBe(getLayout(s).hexes.length)
      expect(NUMBER_SET[s].length).toBe(TILE_SET[s].length - deserts)
      expect(HARBOR_SET[s].length).toBe(getLayout(s).harborSlots.length)
    }
  })
  it('harbor slots are distinct coast edges', () => {
    for (const s of sizes) {
      const slots = getLayout(s).harborSlots
      expect(new Set(slots).size).toBe(slots.length)
    }
  })
})

describe('generate', () => {
  it('is deterministic for a seed', () => {
    const a = generate('amber-cedar-1', DEFAULT_OPTIONS)
    const b = generate('amber-cedar-1', DEFAULT_OPTIONS)
    expect(a.tiles).toEqual(b.tiles)
    expect(a.harbors.map((h) => h.kind)).toEqual(b.harbors.map((h) => h.kind))
  })

  it('uses exactly the right components', () => {
    for (const s of sizes) {
      const b = generate('x', opts({ size: s }))
      expect(sorted(b.tiles.map((t) => t.resource))).toEqual(sorted(TILE_SET[s]))
      expect(sorted(b.tiles.filter((t) => t.number != null).map((t) => t.number!))).toEqual(sorted(NUMBER_SET[s]))
      expect(b.tiles.every((t) => (t.resource === 'desert') === (t.number == null))).toBe(true)
      expect(sorted(b.harbors.map((h) => h.kind))).toEqual(sorted(HARBOR_SET[s]))
    }
  })

  it('never puts 6 and 8 next to each other by default', () => {
    for (const s of sizes) for (let i = 0; i < 50; i++) {
      const b = generate(`seed-${i}`, opts({ size: s }))
      expect(b.relaxed).toEqual([])
      for (const h of b.layout.hexes) for (const n of h.neighbors) {
        const p = b.tiles[h.id].number, q = b.tiles[n].number
        expect([6, 8].includes(p!) && [6, 8].includes(q!)).toBe(false)
      }
    }
  })

  it('honors desert placement', () => {
    for (const s of sizes) {
      const c = generate('d', opts({ size: s, desert: 'center' }))
      expect(c.tiles.filter((t) => t.resource === 'desert').every((t) => !c.layout.hexes[t.hex].coastal)).toBe(true)
      const e = generate('d', opts({ size: s, desert: 'edge' }))
      expect(e.tiles.filter((t) => t.resource === 'desert').every((t) => e.layout.hexes[t.hex].coastal)).toBe(true)
    }
  })

  it('can satisfy every rule at once', () => {
    const all = opts({ noAdjacent212: true, noSameResourceAdjacent: true, resourceEquity: true,
      maxIntersectionPips: 11, harborNoOwnResource: true })
    for (const s of sizes) for (let i = 0; i < 10; i++) {
      const b = generate(`strict-${i}`, { ...all, size: s })
      expect(b.relaxed).toEqual([])
      expect(resourceSpread(b.tiles)).toBeLessThanOrEqual(1)
      expect(Math.max(...intersectionPips(b.layout, b.tiles).values())).toBeLessThanOrEqual(11)
      for (const h of b.layout.hexes) for (const n of h.neighbors) {
        if (b.tiles[h.id].resource !== 'desert') expect(b.tiles[n].resource).not.toBe(b.tiles[h.id].resource)
      }
    }
  })

  it('spiral mode uses the fixed token order and still avoids 6/8 neighbors', () => {
    for (let i = 0; i < 20; i++) {
      const b = generate(`sp-${i}`, opts({ numberMode: 'spiral', noSameNumberAdjacent: false }))
      expect(b.relaxed).toEqual([])
    }
  })

  it('hot clusters and inland 6/8 win over "no 6/8 neighbors", and nothing else is dropped', () => {
    const hot = (n: number | null) => n === 6 || n === 8
    for (const s of sizes) for (let i = 0; i < 15; i++) {
      const c = generate(`cl-${i}`, opts({ size: s, clusterHot: true }))
      expect(c.relaxed).toEqual(['noAdjacent68'])
      for (const t of c.tiles) if (hot(t.number)) expect(c.layout.hexes[t.hex].neighbors.some((n) => hot(c.tiles[n].number))).toBe(true)
      const inl = generate(`in-${i}`, opts({ size: s, hotNumbers: 'inland' }))
      expect(inl.relaxed).toEqual(['noAdjacent68'])
      for (const t of inl.tiles) if (hot(t.number)) expect(inl.layout.hexes[t.hex].coastal).toBe(false)
    }
  })
})
