import { randomSeed } from './engine/rng'
import { DEFAULT_OPTIONS, MODES, type Options } from './engine/types'

// Shared links are untrusted input: anything in the hash may be hand-edited or
// from an older version of the app. Every value is checked against what the
// generator understands, and anything unknown falls back to the default.

const SIZES: readonly string[] = ['3-4', '5-6']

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
    } else if (k === 'size' && SIZES.includes(v)) {
      set(k, v as Options['size'])
    } else if (k === 'mode' && (MODES as readonly string[]).includes(v)) {
      set(k, v as Options['mode'])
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
    q.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v))
  }
  if (s.heatmap) q.set('heat', '1')
  return `#${q}`
}
