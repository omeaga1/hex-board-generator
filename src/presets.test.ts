import { describe, expect, it } from 'vitest'
import { generate } from './engine/generate'
import { pips } from './engine/score'
import { DEFAULT_OPTIONS, type Board } from './engine/types'
import { CHAOS, chaosIndex, SCENARIOS } from './presets'

const sizes = ['3-4', '5-6'] as const

describe('presets', () => {
  it('default options sit on a chaos stop', () => {
    expect(chaosIndex(DEFAULT_OPTIONS)).toBeGreaterThanOrEqual(0)
  })

  it('every chaos stop and scenario is satisfiable and fast on both sizes', () => {
    for (const size of sizes) {
      for (const set of [...CHAOS.map((c) => c.rules), ...SCENARIOS.map((s) => s.set)]) {
        const t = performance.now()
        for (let i = 0; i < 10; i++) expect(generate(`p${i}`, { ...DEFAULT_OPTIONS, ...set, size }).relaxed).toEqual([])
        expect((performance.now() - t) / 10).toBeLessThan(50)
      }
    }
  })

  it('scenario rules hold', () => {
    const hot = (b: Board) => b.tiles.filter((t) => t.number === 6 || t.number === 8)
    for (const size of sizes) for (let i = 0; i < 10; i++) {
      const famine = generate(`f${i}`, { ...DEFAULT_OPTIONS, size, scarce: 'hills' })
      expect(famine.tiles.filter((t) => t.resource === 'hills').every((t) => pips(t.number) <= 2)).toBe(true)
      const rush = generate(`r${i}`, { ...DEFAULT_OPTIONS, size, rich: 'mountains' })
      expect(rush.tiles.filter((t) => t.resource === 'mountains').every((t) => pips(t.number) >= 4)).toBe(true)
      const coast = generate(`c${i}`, { ...DEFAULT_OPTIONS, size, hotNumbers: 'coast' })
      expect(hot(coast).every((t) => coast.layout.hexes[t.hex].coastal)).toBe(true)
      const wild = generate(`w${i}`, { ...DEFAULT_OPTIONS, ...CHAOS[4].rules, size })
      expect(hot(wild).every((t) => wild.layout.hexes[t.hex].neighbors.some((n) => [6, 8].includes(wild.tiles[n].number!)))).toBe(true)
    }
  })
})
