import type { Resource } from './engine/types'

/**
 * Player-supplied tile art. Images are downscaled in the browser and kept in this device's
 * IndexedDB only: they are never uploaded and never shipped with the site.
 */

export type ArtSlot = Resource | 'sea' | 'harbor'
export type CustomArt = Partial<Record<ArtSlot, string>>

export const ART_SLOTS: { id: ArtSlot; label: string; hint: string }[] = [
  { id: 'forest', label: 'Forest', hint: 'Lumber tile' },
  { id: 'pasture', label: 'Pasture', hint: 'Wool tile' },
  { id: 'fields', label: 'Fields', hint: 'Grain tile' },
  { id: 'hills', label: 'Hills', hint: 'Brick tile' },
  { id: 'mountains', label: 'Mountains', hint: 'Ore tile' },
  { id: 'desert', label: 'Desert', hint: 'Robber starts here' },
  { id: 'sea', label: 'Ocean frame', hint: 'Fills the water around the island' },
  { id: 'harbor', label: 'Harbor', hint: 'Shown at each harbor, ideally with a transparent background' },
]

const DB = 'hex-board-art'
const STORE = 'images'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function loadArt(): Promise<CustomArt> {
  try {
    const db = await open()
    return await new Promise((resolve) => {
      const out: CustomArt = {}
      const req = db.transaction(STORE).objectStore(STORE).openCursor()
      req.onsuccess = () => {
        const cur = req.result
        if (!cur) return resolve(out)
        if (typeof cur.value === 'string') out[cur.key as ArtSlot] = cur.value
        cur.continue()
      }
      req.onerror = () => resolve(out)
    })
  } catch {
    return {}
  }
}

export const saveArt = (slot: ArtSlot, dataUrl: string) => tx('readwrite', (s) => s.put(dataUrl, slot))
export const removeArt = (slot: ArtSlot) => tx('readwrite', (s) => s.delete(slot))
export const clearArt = () => tx('readwrite', (s) => s.clear())

/**
 * Shrink an uploaded picture so boards stay fast and exports stay small. Tiles are cropped to a
 * centered square (the board crops them to a hex); the ocean keeps its proportions.
 */
export async function prepareImage(file: File, slot: ArtSlot): Promise<string> {
  const bmp = await createImageBitmap(file)
  const max = slot === 'sea' ? 1400 : 640
  let sw = bmp.width, sh = bmp.height, sx = 0, sy = 0
  if (slot !== 'sea') {
    const side = Math.min(sw, sh)
    sx = (sw - side) / 2; sy = (sh - side) / 2; sw = sh = side
  }
  const k = Math.min(1, max / Math.max(sw, sh))
  const c = document.createElement('canvas')
  c.width = Math.round(sw * k)
  c.height = Math.round(sh * k)
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height)
  bmp.close()
  // WebP keeps transparency (harbor art) and is small; browsers without it fall back to PNG.
  const webp = c.toDataURL('image/webp', 0.88)
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL(slot === 'harbor' ? 'image/png' : 'image/jpeg', 0.9)
}

const MODE_KEY = 'hex-board-art-mode'
export function getArtMode(): 'painted' | 'custom' {
  try { return localStorage.getItem(MODE_KEY) === 'custom' ? 'custom' : 'painted' } catch { return 'painted' }
}
export function setArtMode(m: 'painted' | 'custom') {
  try { localStorage.setItem(MODE_KEY, m) } catch { /* private mode: lasts for this visit only */ }
}
