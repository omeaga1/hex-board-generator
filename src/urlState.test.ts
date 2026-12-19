import { describe, expect, it } from 'vitest'
import { generate } from './engine/generate'
import { DEFAULT_OPTIONS, type Options } from './engine/types'
import { cleanSeed, parseHash, serializeHash } from './urlState'

describe('url state', () => {
  it('round-trips seed, options and heatmap', () => {
    const options: Options = { ...DEFAULT_OPTIONS, size: '5-6', noAdjacent68: false, noSameResourceAdjacent: true,
      resourceEquity: false }
    const s = { seed: 'amber-cedar-42', options, heatmap: true }
    expect(parseHash(serializeHash(s))).toEqual(s)
  })

  it('round-trips the game mode and rejects unknown ones', () => {
    const options: Options = { ...DEFAULT_OPTIONS, mode: 'explorers-pirates', revealFog: true }
    const s = { seed: 'fog-1', options, heatmap: false }
    expect(serializeHash(s)).toBe('#seed=fog-1&mode=explorers-pirates&revealFog=1')
    expect(parseHash(serializeHash(s))).toEqual(s)
    expect(parseHash('#seed=a&mode=<script>').options.mode).toBe('base')
  })

  it('leaves defaults out of the link', () => {
    expect(serializeHash({ seed: 'abc', options: DEFAULT_OPTIONS, heatmap: false })).toBe('#seed=abc')
  })

  it('ignores unknown or malformed values instead of crashing the generator', () => {
    const { options } = parseHash('#seed=a&size=7-8&numberMode=x&desert=moon&hotNumbers=lava&rich=gold&scarce=&maxIntersectionPips=abc&noAdjacent68=yes')
    expect(options).toEqual(DEFAULT_OPTIONS)
    expect(() => generate('a', options)).not.toThrow()
  })

  it('still opens links from the older version that had more rules', () => {
    const { seed, options } = parseHash('#seed=old-link-1&size=5-6&numberMode=spiral&rich=mountains&maxIntersectionPips=11&clusterHot=1')
    expect(seed).toBe('old-link-1')
    expect(options).toEqual({ ...DEFAULT_OPTIONS, size: '5-6' })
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
