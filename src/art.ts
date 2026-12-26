import type { Resource } from './engine/types'

/* Small marks drawn as vectors on top of the rendered tiles. The tiles themselves come from art/render_tiles.py. */

const f = (n: number) => n.toFixed(1)
const f2 = (n: number) => n.toFixed(2)

/** Tiny deterministic RNG so a board always looks the same way. */
export function hexRng(seed: number): () => number {
  let a = Math.imul(seed + 1, 2654435761)
  return () => {
    a = Math.imul(a ^ (a >>> 15), 2246822519)
    a = Math.imul(a ^ (a >>> 13), 3266489917)
    return ((a ^= a >>> 16) >>> 0) / 4294967296
  }
}

/** One flat color per terrain: harbor rings, and what shows if a tile picture can't load. */
export const COLOR: Record<Resource, string> = {
  forest: '#2f7a3d', pasture: '#86b94c', fields: '#e6ae35', hills: '#cf6238', mountains: '#8794a5',
  desert: '#e6c27c', gold: '#d9a02c', lake: '#2f9cb5', sea: '#1f7a97',
}

/** A small leaping fish. */
export function fishIcon(x: number, y: number, sc = 1): string {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f2(sc)})">
    <path d="M-9 0C-5-6 4-6 7 0C4 6-5 6-9 0Z" fill="#e8f1f5" stroke="#35627a" stroke-width=".8"/>
    <path d="M7 0L12-4.5V4.5Z" fill="#c7dbe5" stroke="#35627a" stroke-width=".8" stroke-linejoin="round"/>
    <circle cx="-5" cy="-1" r=".9" fill="#1d2a33"/><path d="M-1-3.5Q1 0-1 3.5" stroke="#35627a" stroke-width=".6" fill="none"/></g>`
}

/** Glassworks and quarry: a round sign at the back of the tile. (The castle and the oasis are whole tiles.) */
export function signArt(kind: 'glassworks' | 'quarry', x: number, y: number): string {
  const icon = kind === 'glassworks'
    ? `<path d="M-6 6V-2l-2-5h16l-2 5v8Z" fill="#9ed8e8" stroke="#2b5566" stroke-width="1"/><path d="M-3-6v-4h6v4" fill="none" stroke="#2b5566" stroke-width="1"/><path d="M-3 0h2" stroke="#fff" stroke-width="1.2"/>`
    : `<path d="M-9 6L-4-4L2 1L5-6L10 6Z" fill="#9aa4ae" stroke="#3a424b" stroke-width="1" stroke-linejoin="round"/><path d="M-6 6l3-5M3 6l2-4" stroke="#3a424b" stroke-width=".8"/>`
  return `<g transform="translate(${f(x)} ${f(y - 34)}) scale(.9)"><circle r="12" fill="#f7eedb" stroke="#6b4a2a" stroke-width="2.4"/>${icon}</g>`
}
