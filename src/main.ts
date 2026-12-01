import './style.css'

type Resource = 'forest' | 'pasture' | 'fields' | 'hills' | 'mountains' | 'desert'

// Original flat palette, chosen to match the familiar color conventions at the table.
const COLORS: Record<Resource, string> = {
  forest: '#2f6b3a',
  pasture: '#9ccc65',
  fields: '#e8c547',
  hills: '#c8643b',
  mountains: '#8a8f98',
  desert: '#e3d3a4',
}

// Base game, 3–4 players: 19 land hexes in rows of 3-4-5-4-3.
const ROWS = [3, 4, 5, 4, 3]
const TILES: Resource[] = [
  ...Array(4).fill('forest'), ...Array(4).fill('pasture'), ...Array(4).fill('fields'),
  ...Array(3).fill('hills'), ...Array(3).fill('mountains'), 'desert',
]
const NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const pips = (n: number) => 6 - Math.abs(7 - n)

function render(): string {
  const tiles = shuffle(TILES)
  const nums = shuffle(NUMBERS)
  const size = 50
  const w = Math.sqrt(3) * size
  const h = 1.5 * size
  let out = ''
  let t = 0
  ROWS.forEach((count, r) => {
    const offset = (5 - count) * (w / 2)
    for (let c = 0; c < count; c++) {
      const cx = offset + c * w + w / 2 + 20
      const cy = r * h + size + 20
      const res = tiles[t++]
      const points = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 180) * (60 * i - 30)
        return `${cx + size * Math.cos(a)},${cy + size * Math.sin(a)}`
      }).join(' ')
      out += `<polygon points="${points}" fill="${COLORS[res]}" stroke="#f6efe0" stroke-width="3"/>`
      if (res !== 'desert') {
        const n = nums.pop()!
        const hot = n === 6 || n === 8
        out += `<circle cx="${cx}" cy="${cy}" r="17" fill="#f8f1e0" stroke="#5a4a32" stroke-width="1"/>`
        out += `<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="16" font-weight="700" fill="${hot ? '#c0392b' : '#2b2b2b'}">${n}</text>`
        const p = pips(n)
        for (let i = 0; i < p; i++) {
          out += `<circle cx="${cx + (i - (p - 1) / 2) * 4}" cy="${cy + 11}" r="1.4" fill="${hot ? '#c0392b' : '#2b2b2b'}"/>`
        }
      }
    }
  })
  const vbW = 5 * w + 40
  const vbH = 4 * h + 2 * size + 40
  return `<svg viewBox="0 0 ${vbW} ${vbH}" role="img" aria-label="Generated board">${out}</svg>`
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header><h1>Hex Board Generator</h1><p>Base game, 3–4 players. Early preview.</p></header>
  <main id="board"></main>
  <button id="roll">New board</button>
`
const board = document.querySelector<HTMLElement>('#board')!
const draw = () => { board.innerHTML = render() }
document.querySelector('#roll')!.addEventListener('click', draw)
draw()
