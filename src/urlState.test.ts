import { describe, expect, it } from 'vitest'
import { generate } from './engine/generate'
import { DEFAULT_OPTIONS, type Options } from './engine/types'
import { CHAOS, SCENARIOS } from './presets'
import { cleanSeed, parseHash, serializeHash } from './urlState'

describe('url state', () => {
  it('round-trips seed, options and heatmap', () => {
    const options: Options = { ...DEFAULT_OPTIONS, size: '5-6', desert: 'center', maxIntersectionPips: 11,
      noAdjacent68: false, rich: 'mountains', hotNumbers: 'coast' }
    const s = { seed: 'amber-cedar-42', options, heatmap: true }
    expect(parseHash(serializeHash(s))).toEqual(s)
  })

  it('round-trips every chaos stop and scenario', () => {
    for (const set of [...CHAOS.map((c) => c.rules), ...SCENARIOS.map((x) => x.set)]) {
      const s = { seed: 'x', options: { ...DEFAULT_OPTIONS, ...set }, heatmap: false }
      expect(parseHash(serializeHash(s))).toEqual(s)
    }
  })

  it('leaves defaults out of the link', () => {
    expect(serializeHash({ seed: 'abc', options: DEFAULT_OPTIONS, heatmap: false })).toBe('#seed=abc')
  })

  it('ignores unknown or malformed values instead of crashing the generator', () => {
    const { options } = parseHash('#seed=a&size=7-8&numberMode=x&desert=moon&hotNumbers=lava&rich=gold&scarce=&maxIntersectionPips=abc&noAdjacent68=yes')
    expect(options).toEqual(DEFAULT_OPTIONS)
    expect(() => generate('a', options)).not.toThrow()
  })

  it('rejects out-of-range pip caps', () => {
    for (const v of ['0', '-3', '10.5', '1e9', 'Infinity']) {
      expect(parseHash(`#maxIntersectionPips=${v}`).options.maxIntersectionPips).toBeNull()
    }
    expect(parseHash('#maxIntersectionPips=10').options.maxIntersectionPips).toBe(10)
  })

  it('strips markup from seeds so a shared link cannot inject HTML', () => {
    const s = parseHash(`#seed=${encodeURIComponent('<img src=x onerror=alert(1)>')}`).seed
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(s).not.toContain('<')
  })

  it('falls back to a fresh seed when none is usable', () => {
    expect(cleanSeed('')).toMatch(/^[a-z]+-[a-z]+-\d+$/)
    expect(cleanSeed('<>"')).toMatch(/^[a-z]+-[a-z]+-\d+$/)
    expect(cleanSeed('a'.repeat(200))).toHaveLength(48)
  })
})
