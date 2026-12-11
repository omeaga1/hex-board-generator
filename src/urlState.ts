import { randomSeed } from './engine/rng'
import { DEFAULT_OPTIONS, type Options, type Producing } from './engine/types'

// Shared links are untrusted input: anything in the hash may be hand-edited or
// from an older version of the app. Every value is checked against what the
// generator understands, and anything unknown falls back to the default.

const PRODUCING: readonly Producing[] = ['forest', 'pasture', 'fields', 'hills', 'mountains']

const ENUMS: Partial<Record<keyof Options, readonly string[]>> = {
  size: ['3-4', '5-6'],
  numberMode: ['random', 'spiral'],
  desert: ['random', 'center', 'edge'],
  hotNumbers: ['anywhere', 'coast', 'inland'],
}

const SEED_MAX = 48

/** Keep seeds to plain word characters so they are safe to show in the page and in file names. */
export function cleanSeed(raw: string | null | undefined): string {
  const s = (raw ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, SEED_MAX)
  return s || randomSeed()
}

export function parseOptions(q: URLSearchParams): Options {
  const o: Options = { ...DEFAULT_OPTIONS }
  const set = <K extends keyof Options>(k: K, v: Options[K]) => { o[k] = v }
  for (const k of Object.keys(o) as (keyof Options)[]) {
    const v = q.get(k)
    if (v == null) continue
    const def = DEFAULT_OPTIONS[k]
    if (typeof def === 'boolean') {
      if (v === '1' || v === '0') set(k, (v === '1') as never)
    } else if (k === 'maxIntersectionPips') {
      const n = Number(v)
      set(k, v !== '' && Number.isInteger(n) && n >= 1 && n <= 30 ? n : null)
    } else if (k === 'rich' || k === 'scarce') {
      set(k, (PRODUCING as readonly string[]).includes(v) ? (v as Producing) : null)
    } else if (ENUMS[k]?.includes(v)) {
      set(k, v as never)
    }
  }
  return o
}

export interface UrlState { seed: string; options: Options; heatmap: boolean }

export function parseHash(hash: string): UrlState {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  return { seed: cleanSeed(q.get('seed')), options: parseOptions(q), heatmap: q.get('heat') === '1' }
}

export function serializeHash(s: UrlState): string {
  const q = new URLSearchParams({ seed: s.seed })
  for (const [k, v] of Object.entries(s.options)) {
    if (v === DEFAULT_OPTIONS[k as keyof Options]) continue
    q.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : v == null ? '' : String(v))
  }
  if (s.heatmap) q.set('heat', '1')
  return `#${q}`
}
