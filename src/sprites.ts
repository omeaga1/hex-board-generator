import type { Resource } from './engine/types'

/** Size of a tile picture in board units, and where the tile's center sits in it (see art/render_tiles.py). */
export const SPRITE = { w: 100, h: 150, cx: 50, cy: 87.5 }

const VARIANTS: Partial<Record<Resource | 'fog', number>> = { forest: 3, pasture: 3, fields: 3, hills: 3, mountains: 3, gold: 2 }
const TURNED = ['forest', 'pasture', 'fields', 'hills', 'mountains', 'gold', 'desert', 'fog'] // also drawn flat side up

/** Which picture a tile uses. The variant depends only on its place, so a board always looks the same. */
export function tileSprite(kind: Resource | 'fog', hex: number, flat: boolean): string {
  const turned = flat && TURNED.includes(kind)
  const n = Math.min(VARIANTS[kind] ?? 1, turned ? 2 : 3)
  return `${kind}-${(Math.imul(hex + 3, 2654435761) >>> 20) % n}${turned ? '-flat' : ''}`
}

export const spriteUrl = (name: string) => `/tiles/${name}.webp`

const cache = new Map<string, Promise<HTMLImageElement | null>>()
/** Load and decode a picture once. Resolves to null if it can't be loaded, so a board never gets stuck. */
export function loadImage(url: string): Promise<HTMLImageElement | null> {
  let p = cache.get(url)
  if (!p) {
    const img = new Image()
    img.src = url
    p = img.decode().then(() => img, () => { cache.delete(url); return null })
    cache.set(url, p)
  }
  return p
}

/** Pictures as embedded data, which saving an image needs. */
export async function embed(names: Iterable<string>): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  await Promise.all([...new Set(names)].map(async (n) => {
    const blob = await (await fetch(spriteUrl(n))).blob()
    out.set(n, await new Promise<string>((ok, no) => {
      const r = new FileReader()
      r.onload = () => ok(r.result as string)
      r.onerror = no
      r.readAsDataURL(blob)
    }))
  }))
  return out
}
