import './style.css'
import { generate } from './engine/generate'
import { randomSeed } from './engine/rng'
import { parseHash, serializeHash } from './urlState'
import { balance } from './engine/score'
import { MODES, type Board, type Mode, type Options } from './engine/types'
import { MODE_DEFS } from './engine/modes'
import { renderBoard, toSvg, type Rendered } from './render'
import { Dealer } from './deal'
import { embed, loadImage, spriteUrl } from './sprites'
import { initZoom } from './zoom'

type Rule = 'noAdjacent68' | 'noSameNumberAdjacent' | 'resourceEquity' | 'noSameResourceAdjacent'
const RULES: { key: Rule; label: string }[] = [
  { key: 'noAdjacent68', label: '6s and 8s never touch' },
  { key: 'noSameNumberAdjacent', label: 'No matching numbers side by side' },
  { key: 'resourceEquity', label: 'Share good numbers fairly' },
  { key: 'noSameResourceAdjacent', label: 'No matching terrain side by side' },
]

// Upright phones get the wide island maps turned on their side, which makes every tile larger.
const uprightPhone = matchMedia('(max-width: 820px) and (orientation: portrait)')

// ---- state lives in the URL so any board can be shared as a link ----
let { seed, options, heatmap: spots } = parseHash(location.hash)
let board: Board

const writeUrl = () => history.replaceState(null, '', serializeHash({ seed, options, heatmap: spots }))

const toggle = (name: string, label: string) =>
  `<label class="switch"><span>${label}</span><input type="checkbox" name="${name}"></label>`

// the picker, grouped by box
const groups = [...new Set(MODES.map((m) => MODE_DEFS[m].group))]
const modePicker = `<select name="mode" id="mode" aria-label="Game">${groups.map((g) => {
  const ms = MODES.filter((m) => MODE_DEFS[m].group === g)
  const opt = (m: Mode) => `<option value="${m}">${MODE_DEFS[m].name}</option>`
  return ms.length === 1 && MODE_DEFS[ms[0]].name === g ? opt(ms[0]) : `<optgroup label="${g}">${ms.map(opt).join('')}</optgroup>`
}).join('')}</select>`

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header>
    <h1>Hex Board <span>Generator</span></h1>
    <p>Fair, shareable boards for the base game and every expansion</p>
  </header>
  <div class="layout">
    <section class="stage">
      <div id="board" aria-live="polite">
        <div class="zoom-layer"></div>
        <div class="zoom-ctl" aria-label="Zoom">
          <button type="button" id="zoomReset" aria-label="Fit board">Fit</button>
        </div>
      </div>
      <div id="summary"></div>
      <div class="bar">
        <button type="button" id="roll" class="primary">New board</button>
        <button type="button" id="share">Copy link</button>
        <button type="button" id="png">Save image</button>
        <span class="zoom-btns">
          <button type="button" id="zoomOut" aria-label="Zoom out">−</button>
          <button type="button" id="zoomIn" aria-label="Zoom in">+</button>
        </span>
        <span class="kbd">or press <b>Space</b></span>
      </div>
    </section>
    <form id="opts" class="panel" aria-label="Board options">
      <div class="sheet-head">
        <span class="grab" aria-hidden="true"></span>
        <h2>Options</h2>
        <button type="button" id="closeSheet" class="ghost">Done</button>
      </div>
      <fieldset>
        <legend>Game</legend>
        <div class="select">${modePicker}</div>
        <p id="modeNote" class="note"></p>
      </fieldset>
      <fieldset>
        <legend>Players</legend>
        <div class="seg">
          <label><input type="radio" name="size" value="3-4"><span>3–4</span></label>
          <label><input type="radio" name="size" value="5-6"><span>5–6</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Rules</legend>
        ${RULES.map((r) => toggle(r.key, r.label)).join('')}
      </fieldset>
      <fieldset>
        <legend>Show</legend>
        ${toggle('spots', 'Best settlement spots')}
        <div id="fogRow">${toggle('revealFog', 'Reveal what is under the fog')}</div>
      </fieldset>
      <div class="sheet-actions">
        <button type="button" id="png2">Save image</button>
        <button type="button" id="copy2">Copy link</button>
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
const layer = $('.zoom-layer')

function syncForm() {
  form.querySelector<HTMLSelectElement>('select[name=mode]')!.value = options.mode
  form.querySelector<HTMLInputElement>('input[name=revealFog]')!.checked = options.revealFog
  syncModeUi()
  form.querySelectorAll<HTMLInputElement>('input[name=size]').forEach((el) => (el.checked = el.value === options.size))
  for (const r of RULES) form.querySelector<HTMLInputElement>(`input[name=${r.key}]`)!.checked = options[r.key]
  form.querySelector<HTMLInputElement>('input[name=spots]')!.checked = spots
}

function syncModeUi() {
  const def = MODE_DEFS[options.mode]
  $('#modeNote').textContent = def.note
  $('#fogRow').hidden = !def.fog
}

function readForm(): Options {
  const fd = new FormData(form)
  const mode = String(fd.get('mode'))
  return {
    mode: (MODES as readonly string[]).includes(mode) ? (mode as Mode) : 'base',
    revealFog: fd.has('revealFog'),
    size: fd.get('size') === '5-6' ? '5-6' : '3-4',
    noAdjacent68: fd.has('noAdjacent68'),
    noSameNumberAdjacent: fd.has('noSameNumberAdjacent'),
    noSameResourceAdjacent: fd.has('noSameResourceAdjacent'),
    resourceEquity: fd.has('resourceEquity'),
  }
}

function summary(b: Board) {
  const r = balance(b.layout, b.tiles)
  const grade = r.score >= 85 ? 'Very fair' : r.score >= 70 ? 'Fair' : r.score >= 50 ? 'A bit uneven' : 'Uneven'
  const tone = r.score >= 85 ? 'great' : r.score >= 70 ? 'good' : r.score >= 50 ? 'ok' : 'poor'
  $('#summary').innerHTML = `<span class="mode">${MODE_DEFS[options.mode].name.split(':')[0]}</span><span class="grade ${tone}">${grade}</span><span>Best spot <b>${r.topSpot}</b> pips</span><span class="seed">#${seed}</span>`
}

const dealer = new Dealer(layer)
let shown: Rendered | null = null // what is on the page now

/** Put a board on the page. `deal` plays the dealing animation, sweeping the old board off to one side. */
function draw(deal = true, dir: -1 | 1 = -1) {
  board = generate(seed, options)
  const next = renderBoard(board, { spots, upright: uprightPhone.matches })
  // The water and frame rarely change, so leave them alone: only the pieces on top are swapped.
  const same = shown?.scenery === next.scenery && shown.viewBox.join() === next.viewBox.join()
  if (same) layer.querySelector('.live')!.innerHTML = next.live
  else {
    layer.querySelector('svg')?.remove()
    layer.insertAdjacentHTML('afterbegin', toSvg(next))
  }
  shown = next
  if (deal && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) dealer.deal(next, layer.querySelector('svg')!, dir, same)
  else dealer.rest(next)
  summary(board)
  writeUrl()
}

form.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement
  if (t.name === 'spots') {
    spots = t.checked
    draw(false)
    return
  }
  const prev = options
  options = readForm()
  // A new mode or player count changes the board's shape, so start again from the whole board.
  if (prev.mode !== options.mode || prev.size !== options.size) zoom.reset()
  syncModeUi()
  draw(t.name !== 'revealFog')
})
form.addEventListener('submit', (e) => e.preventDefault())

function reroll(dir: -1 | 1 = -1) {
  zoom.reset()
  seed = randomSeed()
  draw(true, dir)
  if ('vibrate' in navigator && matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(8)
}

function flash(btn: HTMLButtonElement, text: string) {
  const label = btn.innerHTML
  btn.textContent = text
  setTimeout(() => (btn.innerHTML = label), 1500)
}

async function copyLink(btn: HTMLButtonElement) {
  try {
    await navigator.clipboard.writeText(location.href)
    flash(btn, 'Copied!')
  } catch {
    // Older browsers, or a page without clipboard access: select the link so it can be copied by hand.
    window.prompt('Copy this link:', location.href)
  }
}

/** On phones, open the system share sheet; elsewhere, or if sharing isn't possible, copy the link. */
async function share(btn: HTMLButtonElement) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Hex board', url: location.href })
      return
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return // the player closed the share sheet
    }
  }
  copyLink(btn)
}

async function savePng() {
  // an SVG drawn as a picture can't load files, so embed every tile picture it uses
  const names = new Set<string>()
  const look = { spots, upright: uprightPhone.matches }
  renderBoard(board, { ...look, src: (n) => { names.add(n); return n } })
  const data = await embed(names)
  const svgText = toSvg(renderBoard(board, { ...look, src: (n) => data.get(n) ?? spriteUrl(n) }))
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText)
  await img.decode()
  const scale = 2400 / img.naturalWidth
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.naturalWidth * scale)
  canvas.height = Math.round(img.naturalHeight * scale)
  // Safari can paint an SVG before the pictures inside it are ready, so paint a few times
  for (let k = 0; k < 3; k++) {
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    await new Promise((r) => setTimeout(r, 60))
  }
  const name = `board-${options.mode}-${options.size}-${seed}.png`
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/png'))
  // Phones: hand the image to the share sheet so it can go straight to Photos or a chat.
  if (blob && navigator.canShare && matchMedia('(pointer: coarse)').matches) {
    const file = new File([blob], name, { type: 'image/png' })
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Hex board' })
        return
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return
      }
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
    form.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - y0)}px)`
  }, { passive: true })
  const end = (e: TouchEvent) => {
    if (y0 == null) return
    const dy = (e.changedTouches[0]?.clientY ?? y0) - y0
    form.style.transform = ''
    y0 = null
    if (dy > 80) setSheet(false)
  }
  head.addEventListener('touchend', end)
  head.addEventListener('touchcancel', end)
}

// ---- pinch-zoom, pan, and swipe the board sideways for a new one ----
// (a swipe only counts for one finger at normal size, so pinching never deals a new board)
const zoom = initZoom(boardEl, layer, (dir) => {
  reroll(dir)
}, () => {})
$('#zoomIn').addEventListener('click', () => zoom.zoomBy(1.6))
$('#zoomOut').addEventListener('click', () => zoom.zoomBy(1 / 1.6))
$('#zoomReset').addEventListener('click', () => zoom.reset(true))

$('#roll').addEventListener('click', () => reroll())
$('#roll2').addEventListener('click', () => reroll())
$('#share').addEventListener('click', (e) => copyLink(e.currentTarget as HTMLButtonElement))
$('#copy2').addEventListener('click', (e) => copyLink(e.currentTarget as HTMLButtonElement))
$('#share2').addEventListener('click', (e) => share(e.currentTarget as HTMLButtonElement))
$('#png').addEventListener('click', savePng)
$('#png2').addEventListener('click', () => { setSheet(false); savePng() })
window.addEventListener('hashchange', () => {
  const next = parseHash(location.hash)
  if (next.seed === seed && JSON.stringify(next.options) === JSON.stringify(options) && next.heatmap === spots) return
  ;({ seed, options, heatmap: spots } = next)
  syncForm()
  draw()
})
document.addEventListener('keydown', (e) => {
  if (e.key !== ' ' || e.repeat || form.classList.contains('open')) return
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLButtonElement) return
  e.preventDefault()
  reroll()
})

uprightPhone.addEventListener('change', () => { if (board) { zoom.reset(); draw(false) } })

syncForm()
loadImage(spriteUrl('water'))
draw()
