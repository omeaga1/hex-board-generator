import { BASE, setBakedTextures, TEX, TEX_SEED, TEX_TILE, textureFilter, type TexKey } from './render'

const SEA_BASE: Record<'sea' | 'sand', string> = { sea: '#2f8fd0', sand: '#f1dca2' }

/**
 * Render each terrain texture once into a small seamless image. Live SVG noise filters
 * on every tile are expensive on phones; painting a cached image pattern is nearly free.
 * Falls back silently to live filters if anything goes wrong.
 */
export async function bakeTextures(): Promise<void> {
  try {
    const keys = Object.keys(TEX) as TexKey[]
    const out: Partial<Record<TexKey, string>> = {}
    await Promise.all(keys.map(async (k, i) => {
      const base = k === 'sea' || k === 'sand' ? SEA_BASE[k] : BASE[k]
      const n = TEX_TILE / 2 // texture is drawn at half its pixel size, so it stays crisp on retina screens
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TEX_TILE}" height="${TEX_TILE}" viewBox="0 0 ${n} ${n}">
        <defs>${textureFilter('f', TEX[k], TEX_SEED(i), true)}</defs>
        <rect width="${n}" height="${n}" fill="${base}" filter="url(#f)"/></svg>`
      const img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await img.decode()
      const c = document.createElement('canvas')
      c.width = c.height = TEX_TILE
      c.getContext('2d')!.drawImage(img, 0, 0)
      out[k] = c.toDataURL('image/jpeg', 0.88)
    }))
    setBakedTextures(out)
  } catch {
    // keep live filters
  }
}
