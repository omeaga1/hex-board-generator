import './style.css'
import { generate } from './engine/generate'
import { randomSeed } from './engine/rng'
import { balance } from './engine/score'
import { DEFAULT_OPTIONS, type Board, type Options } from './engine/types'
import { CHAOS, chaosIndex, RESOURCE_NAME, SCENARIOS, scenarioId } from './presets'
import { renderBoard } from './render'
import { bakeTextures } from './textures'
import { initArtPanel } from './artPanel'
import type { CustomArt } from './customArt'

const RELAXED_LABEL: Record<string, string> = {
  resourceEquity: 'resource equity', maxIntersectionPips: 'pip cap', noSameResourceAdjacent: 'no twins',
  noAdjacent212: 'no 2/12 neighbors', noSameNumberAdjacent: 'no matching neighbors', harborNoOwnResource: 'harbor rule',
  clusterHot: 'hot clusters', hotNumbers: '6/8 placement', rich: 'rich resource', scarce: 'scarce resource',
}

interface View { heatmap: boolean; reveal: boolean }

// ---- state lives in the URL so any board can be shared as a link ----
function readUrl(): { seed: string; options: Options; view: View } {
  const q = new URLSearchParams(location.hash.slice(1))
  const o: Options = { ...DEFAULT_OPTIONS }
  for (const k of Object.keys(o) as (keyof Options)[]) {
    const v = q.get(k)
    if (v == null) continue
    const cur = DEFAULT_OPTIONS[k]
    ;(o as any)[k] = typeof cur === 'boolean' ? v === '1'
      : k === 'maxIntersectionPips' ? (v === '' ? null : Number(v))
      : (k === 'rich' || k === 'scarce') && v === '' ? null : v
  }
  return { seed: q.get('seed') || randomSeed(), options: o, view: { heatmap: q.get('heat') === '1', reveal: false } }
}

function writeUrl() {
  const q = new URLSearchParams({ seed })
  for (const [k, v] of Object.entries(options)) {
    if (v === (DEFAULT_OPTIONS as any)[k]) continue
    q.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : v == null ? '' : String(v))
  }
  if (view.heatmap) q.set('heat', '1')
  history.replaceState(null, '', `#${q}`)
}

let { seed, options, view } = readUrl()
let board: Board
let art: CustomArt = {}

const opt = (v: string, label: string) => `<option value="${v}">${label}</option>`
const resourceOpts = opt('', 'Off') + Object.entries(RESOURCE_NAME).map(([k, v]) => opt(k, v)).join('')

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header>
    <h1>Hex Board <span>Generator</span></h1>
    <p>Balanced, shareable boards for the base game · 3–4 and 5–6 players</p>
  </header>
  <div class="layout">
    <section class="stage">
      <div id="board" aria-live="polite"></div>
      <div class="bar">
        <button id="roll" class="primary">New board</button>
        <button id="share">Copy link</button>
        <button id="png">Save image</button>
        <button id="print">Print</button>
        <span class="spacer"></span>
        <span class="kbd">Press <b>Space</b> to reroll</span>
      </div>
      <p class="swipe-hint">Swipe the board sideways for a new one</p>
      <div id="score"></div>
      <div class="foot" id="foot"></div>
    </section>
    <form id="opts" class="panel" aria-label="Board options">
      <div class="sheet-head">
        <span class="grab" aria-hidden="true"></span>
        <h2>Options</h2>
        <button type="button" id="closeSheet" class="ghost">Done</button>
      </div>
      <fieldset>
        <legend>Players</legend>
        <div class="seg">
          <label><input type="radio" name="size" value="3-4"><span>3–4</span></label>
          <label><input type="radio" name="size" value="5-6"><span>5–6</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Chaos <output id="chaosLabel"></output></legend>
        <input type="range" id="chaos" min="0" max="${CHAOS.length - 1}" step="1">
        <div class="ends"><span>Fair</span><span>Wild</span></div>
        <p class="hint" id="chaosBlurb"></p>
      </fieldset>
      <fieldset>
        <legend>Scenario</legend>
        <select id="scenario">${SCENARIOS.map((s) => opt(s.id, s.label)).join('')}${opt('custom', 'Custom')}</select>
        <p class="hint" id="scenarioBlurb"></p>
      </fieldset>
      <fieldset>
        <legend>View</legend>
        <label class="switch"><input type="checkbox" id="heat"><span>Hot-spot heatmap</span></label>
        <label class="switch"><input type="checkbox" id="reveal"><span>Dramatic reveal</span></label>
      </fieldset>
      <details>
        <summary>Fine-tune rules</summary>
        <fieldset>
          <legend>Numbers</legend>
          <div class="seg">
            <label><input type="radio" name="numberMode" value="random"><span>Random</span></label>
            <label><input type="radio" name="numberMode" value="spiral"><span>Spiral (3–4)</span></label>
          </div>
          <label><input type="checkbox" name="noAdjacent68"> No 6/8 neighbors</label>
          <label><input type="checkbox" name="noSameNumberAdjacent"> No matching neighbors</label>
          <label><input type="checkbox" name="noAdjacent212"> No 2/12 neighbors</label>
          <label><input type="checkbox" name="clusterHot"> Hot clusters (6/8 must touch)</label>
          <label>Pip cap per spot
            <select name="maxIntersectionPips">${opt('', 'Off')}${opt('12', '12')}${opt('11', '11')}${opt('10', '10')}</select></label>
          <label>6s and 8s go
            <select name="hotNumbers">${opt('anywhere', 'Anywhere')}${opt('coast', 'On the coast')}${opt('inland', 'Inland (5–6)')}</select></label>
        </fieldset>
        <fieldset>
          <legend>Tiles</legend>
          <label>Desert
            <select name="desert">${opt('random', 'Anywhere')}${opt('center', 'Center')}${opt('edge', 'Coast')}</select></label>
          <label><input type="checkbox" name="noSameResourceAdjacent"> No twins</label>
          <label><input type="checkbox" name="resourceEquity"> Resource equity</label>
          <label>Scarce resource <select name="scarce">${resourceOpts}</select></label>
          <label>Rich resource <select name="rich">${resourceOpts}</select></label>
        </fieldset>
        <fieldset>
          <legend>Harbors</legend>
          <label><input type="checkbox" name="harborNoOwnResource"> 2:1 harbor never on its own resource</label>
        </fieldset>
      </details>
      <div class="sheet-actions">
        <button type="button" id="png2">Save image</button>
        <button type="button" id="print2">Print</button>
      </div>
    </form>
  </div>
  <div id="backdrop" hidden></div>
  <nav class="mbar" aria-label="Board actions">
    <button type="button" id="openSheet" aria-controls="opts" aria-expanded="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>Options</button>
    <button type="button" id="roll2" class="primary">New board</button>
    <button type="button" id="share2">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M5 12v7h14v-7"/></svg>Share</button>
  </nav>
  <footer>Unofficial fan tool. Not affiliated with or endorsed by any game publisher.</footer>
`

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const form = $<HTMLFormElement>('#opts')
const boardEl = $('#board')
const scoreEl = $('#score')
const chaos = $<HTMLInputElement>('#chaos')
const scenario = $<HTMLSelectElement>('#scenario')

function syncForm() {
  for (const [k, v] of Object.entries(options)) {
    form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[name="${k}"]`).forEach((el) => {
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = Boolean(v)
      else if (el instanceof HTMLInputElement && el.type === 'radio') el.checked = el.value === v
      else el.value = v == null ? '' : String(v)
    })
  }
  const ci = chaosIndex(options)
  chaos.value = String(ci < 0 ? 2 : ci)
  chaos.classList.toggle('custom', ci < 0)
  $('#chaosLabel').textContent = ci < 0 ? 'Custom' : CHAOS[ci].label
  $('#chaosBlurb').textContent = ci < 0 ? 'You have fine-tuned the rules by hand.' : CHAOS[ci].blurb
  const sid = scenarioId(options)
  scenario.value = sid
  $('#scenarioBlurb').textContent = SCENARIOS.find((s) => s.id === sid)?.blurb ?? 'Fine-tuned by hand.'
  $<HTMLInputElement>('#heat').checked = view.heatmap
  $<HTMLInputElement>('#reveal').checked = view.reveal
}

function readForm(): Options {
  const fd = new FormData(form)
  const s = (k: string) => fd.get(k) as string
  return {
    size: s('size') as Options['size'],
    numberMode: s('numberMode') as Options['numberMode'],
    desert: s('desert') as Options['desert'],
    noAdjacent68: fd.has('noAdjacent68'),
    noAdjacent212: fd.has('noAdjacent212'),
    noSameNumberAdjacent: fd.has('noSameNumberAdjacent'),
    noSameResourceAdjacent: fd.has('noSameResourceAdjacent'),
    resourceEquity: fd.has('resourceEquity'),
    maxIntersectionPips: s('maxIntersectionPips') ? Number(s('maxIntersectionPips')) : null,
    harborNoOwnResource: fd.has('harborNoOwnResource'),
    clusterHot: fd.has('clusterHot'),
    hotNumbers: s('hotNumbers') as Options['hotNumbers'],
    scarce: (s('scarce') || null) as Options['scarce'],
    rich: (s('rich') || null) as Options['rich'],
  }
}

function scoreCard(b: Board) {
  const r = balance(b.layout, b.tiles)
  const grade = r.score >= 85 ? 'Very fair' : r.score >= 70 ? 'Fair' : r.score >= 50 ? 'Spicy' : 'Lopsided'
  scoreEl.innerHTML = `
    <div><b>${r.score}<span class="grade">${grade}</span></b><small>Balance</small><div class="meter"><i style="width:${r.score}%"></i></div></div>
    <div><b>${r.topSpot}</b><small>Best spot · pips</small></div>
    <div><b>${r.spread.toFixed(1)}</b><small>Resource gap</small></div>
    <div><b>${r.hotPairs}</b><small>Strong pairs</small></div>`
  const relaxed = b.relaxed.length
    ? `<span class="warn">Couldn't fit every rule here, so this board drops: ${b.relaxed.map((x) => RELAXED_LABEL[x] ?? x).join(', ')}.</span>` : '<span></span>'
  $('#foot').innerHTML = `<span>Seed <code>${seed}</code></span>${relaxed}`
}

let revealTimers: number[] = []
function draw(animate = true) {
  revealTimers.forEach(clearTimeout)
  revealTimers = []
  board = generate(seed, options)
  boardEl.innerHTML = renderBoard(board, { heatmap: view.heatmap, facedown: view.reveal && animate, art })
  const svg = boardEl.querySelector('svg')!
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) svg.classList.add('animate')
  if (view.reveal && animate) dramaticReveal(svg)
  scoreCard(board)
  writeUrl()
}

/** Flip the tiles one at a time in random order, then drop the number tokens. */
function dramaticReveal(svg: SVGSVGElement) {
  const tiles = [...svg.querySelectorAll<SVGGElement>('.tile')]
  const order = tiles.map((_, i) => i).sort(() => Math.random() - 0.5)
  order.forEach((idx, k) => revealTimers.push(window.setTimeout(() => tiles[idx].classList.add('flipped'), 500 + k * 180)))
  revealTimers.push(window.setTimeout(() => svg.classList.add('tokens-in'), 700 + order.length * 180))
}

form.addEventListener('change', (e) => {
  const id = (e.target as HTMLElement).id
  if (id === 'chaos') {
    options = { ...options, ...CHAOS[Number(chaos.value)].rules }
  } else if (id === 'scenario') {
    const sc = SCENARIOS.find((s) => s.id === scenario.value)
    if (sc) options = { ...options, ...sc.set }
  } else if (id === 'heat') {
    view.heatmap = $<HTMLInputElement>('#heat').checked
    syncForm(); draw(false); return
  } else if (id === 'reveal') {
    view.reveal = $<HTMLInputElement>('#reveal').checked
    syncForm(); if (view.reveal) draw(); return
  } else {
    options = readForm()
  }
  syncForm()
  draw()
})
chaos.addEventListener('input', () => {
  const c = CHAOS[Number(chaos.value)]
  $('#chaosLabel').textContent = c.label
  $('#chaosBlurb').textContent = c.blurb
})

function reroll() {
  seed = randomSeed()
  draw()
  if ('vibrate' in navigator && matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(8)
}

async function copyLink(btn: HTMLButtonElement) {
  const label = btn.innerHTML
  try { await navigator.clipboard.writeText(location.href); btn.textContent = 'Copied!' } catch { btn.textContent = 'Copy failed' }
  setTimeout(() => (btn.innerHTML = label), 1500)
}

/** On phones, open the system share sheet; elsewhere, copy the link. */
async function share(btn: HTMLButtonElement) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Hex board', text: `Board ${seed}`, url: location.href }); return } catch { /* cancelled */ return }
  }
  copyLink(btn)
}

async function savePng() {
  const svgText = renderBoard(board, { heatmap: view.heatmap, facedown: false, art })
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText)
  await img.decode()
  const scale = 2400 / img.naturalWidth
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth * scale
  canvas.height = img.naturalHeight * scale
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#10202f'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const name = `board-${options.size}-${seed}.png`
  // Phones: hand the image to the share sheet so it can go straight to Photos or a chat.
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/png'))
  if (blob && navigator.canShare && matchMedia('(pointer: coarse)').matches) {
    const file = new File([blob], name, { type: 'image/png' })
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Hex board' }); return } catch { return }
    }
  }
  const a = document.createElement('a')
  a.download = name
  a.href = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png')
  a.click()
}

// ---- options sheet (phones) ----
const backdrop = $('#backdrop')
const openBtn = $<HTMLButtonElement>('#openSheet')
function setSheet(open: boolean) {
  form.classList.toggle('open', open)
  backdrop.hidden = !open
  openBtn.setAttribute('aria-expanded', String(open))
  document.body.classList.toggle('sheet-open', open)
  if (open) form.scrollTop = 0
}
openBtn.addEventListener('click', () => setSheet(true))
$('#closeSheet').addEventListener('click', () => setSheet(false))
backdrop.addEventListener('click', () => setSheet(false))
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setSheet(false) })
// drag the sheet's handle down to dismiss
{
  let y0: number | null = null
  const head = form.querySelector<HTMLElement>('.sheet-head')!
  head.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY }, { passive: true })
  head.addEventListener('touchmove', (e) => {
    if (y0 == null) return
    const dy = Math.max(0, e.touches[0].clientY - y0)
    form.style.transform = `translateY(${dy}px)`
  }, { passive: true })
  head.addEventListener('touchend', (e) => {
    if (y0 == null) return
    const dy = e.changedTouches[0].clientY - y0
    form.style.transform = ''
    y0 = null
    if (dy > 80) setSheet(false)
  })
}

// ---- swipe the board sideways for a new one ----
{
  let x0 = 0, y0 = 0, t0 = 0
  boardEl.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now() }, { passive: true })
  boardEl.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - t0 < 600) {
      boardEl.classList.remove('swipe-l', 'swipe-r')
      void boardEl.offsetWidth
      boardEl.classList.add(dx < 0 ? 'swipe-l' : 'swipe-r')
      reroll()
    }
  }, { passive: true })
}

$('#roll').addEventListener('click', reroll)
$('#roll2').addEventListener('click', reroll)
$('#share').addEventListener('click', (e) => copyLink(e.currentTarget as HTMLButtonElement))
$('#share2').addEventListener('click', (e) => share(e.currentTarget as HTMLButtonElement))
$('#print').addEventListener('click', () => window.print())
$('#print2').addEventListener('click', () => { setSheet(false); setTimeout(() => window.print(), 250) })
$('#png').addEventListener('click', savePng)
$('#png2').addEventListener('click', savePng)
window.addEventListener('hashchange', () => {
  const next = readUrl()
  if (next.seed === seed && JSON.stringify(next.options) === JSON.stringify(options)) return
  ;({ seed, options } = next)
  syncForm(); draw()
})
document.addEventListener('keydown', (e) => {
  if (e.key === ' ' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLButtonElement)) {
    e.preventDefault(); reroll()
  }
})

syncForm()
// Bake terrain textures once (fast boards on phones), then draw. Never wait more than ~1.2s.
// Custom tile art (if any) is loaded from this browser's storage alongside.
const artReady = initArtPanel(form, (next) => { art = next; if (board) draw(false) }).then((a) => { art = a }, () => {})
Promise.all([Promise.race([bakeTextures(), new Promise((r) => setTimeout(r, 1200))]), artReady]).then(() => draw())
