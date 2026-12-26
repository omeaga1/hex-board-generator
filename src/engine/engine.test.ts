import { describe, expect, it } from 'vitest'
import { generate, HARBOR_SET, NUMBER_SET, TILE_SET } from './generate'
import { getLayout } from './layout'
import { resourceSpread } from './score'
import { DEFAULT_OPTIONS, type BoardSize, type Options } from './types'

const sizes: BoardSize[] = ['3-4', '5-6']
const opts = (o: Partial<Options>): Options => ({ ...DEFAULT_OPTIONS, ...o })
const sorted = <T,>(a: T[]) => [...a].sort()

describe('layouts', () => {
  it('has the right hex counts', () => {
    expect(getLayout('base-3-4').hexes.length).toBe(19)
    expect(getLayout('base-5-6').hexes.length).toBe(30)
  })
  it('center hex of the 3-4 board has six neighbors', () => {
    expect(getLayout('base-3-4').hexes[9].neighbors.length).toBe(6)
  })
  it('component sets match hex counts', () => {
    for (const s of sizes) {
      const deserts = TILE_SET[s].filter((r) => r === 'desert').length
      expect(TILE_SET[s].length).toBe(getLayout(`base-${s}`).hexes.length)
      expect(NUMBER_SET[s].length).toBe(TILE_SET[s].length - deserts)
      expect(HARBOR_SET[s].length).toBe(getLayout(`base-${s}`).harborSlots.length)
    }
  })
  it('harbor slots are distinct coast edges', () => {
    for (const s of sizes) {
      const slots = getLayout(`base-${s}`).harborSlots
      expect(new Set(slots).size).toBe(slots.length)
    }
  })
  it('harbors sit where the printed frame has them', () => {
    // coast edges counted clockwise from the due-west point of the island
    expect(getLayout('base-3-4').harborSlots).toEqual([1, 4, 7, 11, 14, 17, 21, 24, 27])
    expect(getLayout('base-5-6').harborSlots).toEqual([2, 6, 9, 13, 16, 20, 23, 27, 30, 34, 37])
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

  it('keeps the 3-4 player harbors in their printed order', () => {
    for (let i = 0; i < 20; i++) {
      expect(generate(`ports-${i}`, opts({ size: '3-4' })).harbors.map((h) => h.kind))
        .toEqual(['any', 'any', 'hills', 'forest', 'any', 'fields', 'mountains', 'any', 'pasture'])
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

  it('can satisfy every rule at once, quickly', () => {
    const all = opts({ noSameResourceAdjacent: true, resourceEquity: true })
    for (const s of sizes) {
      const t = performance.now()
      for (let i = 0; i < 20; i++) {
        const b = generate(`strict-${i}`, { ...all, size: s })
        expect(b.relaxed).toEqual([])
        expect(resourceSpread(b.tiles)).toBeLessThanOrEqual(1)
        for (const h of b.layout.hexes) for (const n of h.neighbors) {
          if (b.tiles[h.id].resource !== 'desert') expect(b.tiles[n].resource).not.toBe(b.tiles[h.id].resource)
          const p = b.tiles[h.id].number
          if (p != null) expect(b.tiles[n].number).not.toBe(p)
        }
      }
      expect((performance.now() - t) / 20).toBeLessThan(50)
    }
  })

  it('works with every rule switched off', () => {
    const none = opts({ noAdjacent68: false, noSameNumberAdjacent: false, resourceEquity: false })
    for (const s of sizes) expect(generate('loose', { ...none, size: s }).relaxed).toEqual([])
  })
})
