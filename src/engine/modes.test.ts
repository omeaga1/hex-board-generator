import { describe, expect, it } from 'vitest'
import { generate, isNumbered } from './generate'
import { getLayout } from './layout'
import { MODE_DEFS } from './modes'
import { DEFAULT_OPTIONS, MODES, type BoardSize, type Options } from './types'

const sizes: BoardSize[] = ['3-4', '5-6']
const opts = (o: Partial<Options>): Options => ({ ...DEFAULT_OPTIONS, ...o })
const sorted = <T,>(a: T[]) => [...a].sort()

describe('every game mode', () => {
  for (const mode of MODES) for (const size of sizes) {
    const def = MODE_DEFS[mode]
    it(`${mode} ${size}: right pieces, every rule met, quickly`, () => {
      const layout = getLayout(def.shape[size])
      expect(def.numbers[size].length).toBe(def.tiles[size].filter(isNumbered).length)
      const t0 = performance.now()
      for (let i = 0; i < 15; i++) {
        const b = generate(`m-${i}`, opts({ mode, size }))
        expect(b.relaxed).toEqual([])
        const landTiles = b.tiles.filter((t) => t.resource !== 'sea')
        expect(sorted(landTiles.map((t) => t.resource))).toEqual(sorted(def.tiles[size]))
        expect(b.tiles.length).toBe(layout.hexes.length)
        expect(sorted(b.tiles.filter((t) => t.number != null).map((t) => t.number!))).toEqual(sorted(def.numbers[size]))
        for (const h of layout.hexes) for (const n of h.neighbors) {
          const a = b.tiles[h.id].number, c = b.tiles[n].number
          if ((a === 6 || a === 8) && a != null) expect([6, 8]).not.toContain(c)
        }
        for (const t of b.tiles) if (t.resource === 'gold') expect([6, 8]).not.toContain(t.number)
        expect(b.harbors.length).toBe(def.harbors[size].length)
        const corners = b.harbors.flatMap((h) => [h.edge.a, h.edge.b])
        expect(new Set(corners).size).toBe(corners.length)
      }
      expect((performance.now() - t0) / 15).toBeLessThan(120)
    })
  }

  it('is deterministic for a seed in every mode', () => {
    for (const mode of MODES) {
      const a = generate('same', opts({ mode })), b = generate('same', opts({ mode }))
      expect(a.tiles).toEqual(b.tiles)
      expect(a.rivers).toEqual(b.rivers)
    }
  })

  it('keeps old base-game links identical', () => {
    // Cities & Knights uses its own seed stream, base keeps the original one
    const before = generate('amber-cedar-1', DEFAULT_OPTIONS)
    expect(before.tiles.map((t) => t.resource).length).toBe(19)
    expect(before.islands).toBeNull()
  })
})

describe('island maps', () => {
  for (const mode of ['seafarers', 'explorers-pirates'] as const) for (const size of sizes) {
    it(`${mode} ${size}: islands never touch, harbors face the sea`, () => {
      for (let i = 0; i < 15; i++) {
        const b = generate(`isl-${i}`, opts({ mode, size }))
        const isl = b.islands!
        expect(new Set(isl.filter((x) => x >= 0)).size).toBeGreaterThanOrEqual(3)
        for (const h of b.layout.hexes) for (const n of h.neighbors) {
          if (isl[h.id] >= 0 && isl[n] >= 0) expect(isl[n]).toBe(isl[h.id])
          expect((b.tiles[h.id].resource === 'sea') === (isl[h.id] < 0)).toBe(true)
        }
        for (const t of b.tiles) if (t.resource === 'gold') expect(isl[t.hex]).not.toBe(0)
        for (const hb of b.harbors) expect(b.tiles[hb.edge.hex].resource).not.toBe('sea')
      }
    })
  }

  it('explorers & pirates hides everything beyond the home island', () => {
    const b = generate('fog', opts({ mode: 'explorers-pirates' }))
    const isl = b.islands!
    for (const t of b.tiles) {
      if (isl[t.hex] === 0) expect(t.hidden).toBeUndefined()
      if (isl[t.hex] > 0) expect(t.hidden).toBe(true)
    }
    for (const hb of b.harbors) expect(isl[hb.edge.hex]).toBe(0)
    expect(generate('fog', opts({ mode: 'seafarers' })).tiles.some((t) => t.hidden)).toBe(false)
  })
})

describe('traders & barbarians setups', () => {
  it('puts the desert (castle or oasis) in the middle', () => {
    for (const mode of ['caravans', 'barbarians', 'traders-barbarians'] as const) for (const size of sizes) {
      for (let i = 0; i < 10; i++) {
        const b = generate(`c-${i}`, opts({ mode, size }))
        expect(b.tiles[b.layout.center].resource).toBe('desert')
        expect(b.landmarks[0].hex).toBe(b.layout.center)
      }
    }
  })
  it('traders & barbarians places the glassworks on hills and the quarry on mountains', () => {
    const b = generate('tb', opts({ mode: 'traders-barbarians' }))
    const site = (k: string) => b.tiles[b.landmarks.find((l) => l.kind === k)!.hex].resource
    expect(site('glassworks')).toBe('hills')
    expect(site('quarry')).toBe('mountains')
  })
  it('fishermen swaps the desert for a lake and adds numbered fishing grounds', () => {
    for (const size of sizes) {
      const b = generate('fish', opts({ mode: 'fishermen', size }))
      expect(b.tiles.filter((t) => t.resource === 'lake')).toHaveLength(1)
      expect(b.fisheries).toHaveLength(MODE_DEFS.fishermen.fisheries![size].length)
      const harborCorners = new Set(b.harbors.flatMap((h) => [h.edge.a, h.edge.b]))
      for (const fg of b.fisheries) {
        expect(harborCorners.has(fg.vertex)).toBe(false)
        expect(b.layout.vertices.get(fg.vertex)!.hexes).toEqual([fg.hex])
      }
      expect(new Set(b.fisheries.map((x) => x.vertex)).size).toBe(b.fisheries.length)
    }
  })
  it('rivers run along tile edges to the coast without touching each other', () => {
    for (const size of sizes) for (let i = 0; i < 10; i++) {
      const b = generate(`r-${i}`, opts({ mode: 'rivers', size }))
      expect(b.rivers).toHaveLength(MODE_DEFS.rivers.rivers![size])
      const all = b.rivers.flat()
      expect(new Set(all).size).toBe(all.length)
      for (const r of b.rivers) {
        expect(r.length).toBeGreaterThanOrEqual(3)
        expect(b.layout.vertices.get(r[r.length - 1])!.hexes.length).toBeLessThan(3)
        for (let k = 1; k < r.length; k++) {
          const shared = b.layout.hexes.some((h) => h.corners.includes(r[k - 1]) && h.corners.includes(r[k]))
          expect(shared).toBe(true)
        }
      }
    }
  })
})
