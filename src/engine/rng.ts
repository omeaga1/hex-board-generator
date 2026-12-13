// Small, fast, seedable PRNG so a seed always rebuilds the exact same board.
export type Rng = () => number

export function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return h >>> 0
}

export function mulberry32(a: number): Rng {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const rngFromSeed = (seed: string): Rng => mulberry32(hashSeed(seed))

export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const WORDS = ['amber', 'basalt', 'cedar', 'dune', 'ember', 'fjord', 'grove', 'harbor', 'iron', 'juniper',
  'kiln', 'loam', 'meadow', 'north', 'ochre', 'pine', 'quarry', 'ridge', 'slate', 'tide', 'umber', 'vale',
  'wheat', 'yarrow', 'zephyr', 'brick', 'clover', 'delta', 'flint', 'heath']

export function randomSeed(): string {
  const pick = () => WORDS[Math.floor(Math.random() * WORDS.length)]
  return `${pick()}-${pick()}-${Math.floor(Math.random() * 1000)}`
}
