import './style.css'
import { generate } from './engine/generate'
import { randomSeed } from './engine/rng'
import { balance } from './engine/score'
import { DEFAULT_OPTIONS, type Options } from './engine/types'
import { renderBoard } from './render'

const RELAXED_LABEL: Record<string, string> = {
  resourceEquity: 'resource equity',
  maxIntersectionPips: 'pip cap',
  noSameResourceAdjacent: 'no twins',
  noAdjacent212: 'no 2/12 neighbors',
  noSameNumberAdjacent: 'no matching neighbors',
  harborNoOwnResource: 'harbor rule',
}

// ---- state lives in the URL so any board can be shared as a link ----
function readUrl(): { seed: string; options: Options } {
  const q = new URLSearchParams(location.hash.slice(1))
  const o: Options = { ...DEFAULT_OPTIONS }
  for (const k of Object.keys(o) as (keyof Options)[]) {
    const v = q.get(k)
    if (v == null) continue
    const cur = o[k]
    ;(o as any)[k] = typeof cur === 'boolean' ? v === '1' : k === 'maxIntersectionPips' ? (v === '' ? null : Number(v)) : v
  }
  return { seed: q.get('seed') || randomSeed(), options: o }
}

function writeUrl(seed: string, o: Options) {
  const q = new URLSearchParams({ seed })
  for (const [k, v] of Object.entries(o)) {
    if (v === (DEFAULT_OPTIONS as any)[k]) continue
    q.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : v == null ? '' : String(v))
  }
  history.replaceState(null, '', `#${q}`)
}

let { seed, options } = readUrl()

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header>
    <h1>Hex Board Generator</h1>
    <p>Balanced, shareable boards for the base game.</p>
  </header>
  <div class="layout">
    <section class="stage">
      <div id="board"></div>
      <div class="bar">
        <button id="roll" class="primary">New board</button>
        <button id="share">Copy link</button>
      </div>
      <p id="meta"></p>
    </section>
    <form id="opts" class="panel">
      <fieldset>
        <legend>Players</legend>
        <label class="seg"><input type="radio" name="size" value="3-4"> 3–4</label>
        <label class="seg"><input type="radio" name="size" value="5-6"> 5–6</label>
      </fieldset>
      <fieldset>
        <legend>Numbers</legend>
        <label class="seg"><input type="radio" name="numberMode" value="random"> Random</label>
        <label class="seg"><input type="radio" name="numberMode" value="spiral"> Spiral (3–4)</label>
        <label><input type="checkbox" name="noAdjacent68"> No 6/8 neighbors</label>
        <label><input type="checkbox" name="noSameNumberAdjacent"> No matching neighbors</label>
        <label><input type="checkbox" name="noAdjacent212"> No 2/12 neighbors</label>
        <label>Pip cap per spot
          <select name="maxIntersectionPips">
            <option value="">Off</option><option value="12">12</option><option value="11">11</option><option value="10">10</option>
          </select>
        </label>
      </fieldset>
      <fieldset>
        <legend>Tiles</legend>
        <label>Desert
          <select name="desert"><option value="random">Anywhere</option><option value="center">Center</option><option value="edge">Coast</option></select>
        </label>
        <label><input type="checkbox" name="noSameResourceAdjacent"> No twins (same resource apart)</label>
        <label><input type="checkbox" name="resourceEquity"> Resource equity</label>
      </fieldset>
      <fieldset>
        <legend>Harbors</legend>
        <label><input type="checkbox" name="harborNoOwnResource"> 2:1 harbor never on its own resource</label>
      </fieldset>
    </form>
  </div>
`

const form = document.querySelector<HTMLFormElement>('#opts')!
const boardEl = document.querySelector<HTMLElement>('#board')!
const metaEl = document.querySelector<HTMLElement>('#meta')!

function syncForm() {
  for (const [k, v] of Object.entries(options)) {
    const els = form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[name="${k}"]`)
    els.forEach((el) => {
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = Boolean(v)
      else if (el instanceof HTMLInputElement && el.type === 'radio') el.checked = el.value === v
      else el.value = v == null ? '' : String(v)
    })
  }
}

function readForm(): Options {
  const fd = new FormData(form)
  const cap = fd.get('maxIntersectionPips') as string
  return {
    size: fd.get('size') as Options['size'],
    numberMode: fd.get('numberMode') as Options['numberMode'],
    desert: fd.get('desert') as Options['desert'],
    noAdjacent68: fd.has('noAdjacent68'),
    noAdjacent212: fd.has('noAdjacent212'),
    noSameNumberAdjacent: fd.has('noSameNumberAdjacent'),
    noSameResourceAdjacent: fd.has('noSameResourceAdjacent'),
    resourceEquity: fd.has('resourceEquity'),
    maxIntersectionPips: cap ? Number(cap) : null,
    harborNoOwnResource: fd.has('harborNoOwnResource'),
  }
}

function draw() {
  const b = generate(seed, options)
  boardEl.innerHTML = renderBoard(b)
  const bal = balance(b.layout, b.tiles)
  const relaxed = b.relaxed.length
    ? ` · Couldn't fit: ${b.relaxed.map((r) => RELAXED_LABEL[r] ?? r).join(', ')}`
    : ''
  metaEl.textContent = `Seed ${seed} · Balance ${bal.score}/100 · Best spot ${bal.topSpot} pips${relaxed}`
  writeUrl(seed, options)
}

form.addEventListener('change', () => { options = readForm(); draw() })
document.querySelector('#roll')!.addEventListener('click', () => { seed = randomSeed(); draw() })
document.querySelector('#share')!.addEventListener('click', async (e) => {
  const btn = e.currentTarget as HTMLButtonElement
  try { await navigator.clipboard.writeText(location.href); btn.textContent = 'Copied!' } catch { btn.textContent = 'Copy failed' }
  setTimeout(() => (btn.textContent = 'Copy link'), 1500)
})
window.addEventListener('hashchange', () => { ({ seed, options } = readUrl()); syncForm(); draw() })

syncForm()
draw()
