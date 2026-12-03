import { PALETTE } from './art'
import { ART_SLOTS, clearArt, getArtMode, loadArt, prepareImage, removeArt, saveArt, setArtMode, type ArtSlot, type CustomArt } from './customArt'

const SWATCH: Record<ArtSlot, string> = {
  ...Object.fromEntries(Object.entries(PALETTE).map(([k, [l, m, d]]) => [k, `linear-gradient(135deg, ${l}, ${m} 55%, ${d})`])),
  sea: 'linear-gradient(135deg, #5fb6e6, #2f8fd0 55%, #155a8f)',
  harbor: 'linear-gradient(135deg, #a97445, #6b4a2a)',
} as Record<ArtSlot, string>

/**
 * "Tile art" control in the options panel plus the dialog where players load their own images.
 * Calls onChange with the art the board should use (empty when the painted set is active).
 */
export async function initArtPanel(form: HTMLFormElement, onChange: (art: CustomArt) => void): Promise<CustomArt> {
  let stored = await loadArt()
  let mode = getArtMode()
  const active = (): CustomArt => (mode === 'custom' ? stored : {})

  const fs = document.createElement('fieldset')
  fs.className = 'art-field'
  fs.innerHTML = `
    <legend>Tile art</legend>
    <div class="seg">
      <label><input type="radio" name="artMode" value="painted"><span>Painted</span></label>
      <label><input type="radio" name="artMode" value="custom"><span>My images</span></label>
    </div>
    <button type="button" class="art-open">Choose images…</button>
    <p class="hint art-hint"></p>`
  const details = form.querySelector('details')
  if (details) details.before(fs)
  else form.append(fs)

  const dlg = document.createElement('dialog')
  dlg.className = 'art-dialog'
  dlg.innerHTML = `
    <form method="dialog">
      <header><h2>Your tile art</h2><button value="done" class="ghost">Done</button></header>
      <p class="hint">Pick a picture for any piece. Anything you leave empty keeps the painted art.
        Images stay on this device, saved in this browser only. They are never uploaded.</p>
      <div class="art-grid">${ART_SLOTS.map((s) => `
        <div class="art-slot" data-slot="${s.id}">
          <div class="art-thumb" style="background-image:${SWATCH[s.id]}"></div>
          <div class="art-meta"><b>${s.label}</b><small>${s.hint}</small>
            <div class="art-btns">
              <label class="btn">Upload<input type="file" accept="image/*" hidden></label>
              <button type="button" class="art-clear">Remove</button>
            </div>
          </div>
        </div>`).join('')}
      </div>
      <footer><button type="button" class="art-reset">Remove all</button><span class="art-status" role="status"></span></footer>
    </form>`
  document.body.append(dlg)

  const status = dlg.querySelector<HTMLElement>('.art-status')!
  const sync = () => {
    fs.querySelectorAll<HTMLInputElement>('input[name=artMode]').forEach((r) => (r.checked = r.value === mode))
    const n = Object.keys(stored).length
    fs.querySelector('.art-hint')!.textContent = n
      ? `${n} of ${ART_SLOTS.length} pieces have your images${mode === 'painted' ? ' (switched off)' : ''}.`
      : 'Load your own pictures for any terrain, the ocean, or harbors.'
    for (const el of dlg.querySelectorAll<HTMLElement>('.art-slot')) {
      const id = el.dataset.slot as ArtSlot
      const url = stored[id]
      el.querySelector<HTMLElement>('.art-thumb')!.style.backgroundImage = url ? `url("${url}")` : SWATCH[id]
      el.classList.toggle('has', Boolean(url))
      el.querySelector<HTMLButtonElement>('.art-clear')!.disabled = !url
    }
  }
  const changed = () => { sync(); onChange(active()) }

  // keep these controls from triggering a board reroll in the main form handler
  fs.addEventListener('change', (e) => {
    e.stopPropagation()
    const t = e.target as HTMLInputElement
    if (t.name !== 'artMode') return
    mode = t.value === 'custom' ? 'custom' : 'painted'
    setArtMode(mode)
    changed()
    if (mode === 'custom' && !Object.keys(stored).length) dlg.showModal()
  })
  fs.querySelector('.art-open')!.addEventListener('click', () => dlg.showModal())

  dlg.addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement
    const slot = input.closest<HTMLElement>('.art-slot')?.dataset.slot as ArtSlot | undefined
    const file = input.files?.[0]
    if (!slot || !file) return
    status.textContent = 'Loading…'
    try {
      const url = await prepareImage(file, slot)
      await saveArt(slot, url).catch(() => { status.textContent = 'Could not save on this device; using it for this visit only.' })
      stored = { ...stored, [slot]: url }
      if (mode !== 'custom') { mode = 'custom'; setArtMode(mode) }
      if (status.textContent === 'Loading…') status.textContent = ''
      changed()
    } catch {
      status.textContent = 'That file could not be read as an image.'
    }
    input.value = ''
  })
  dlg.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button')
    if (!btn) return
    if (btn.classList.contains('art-clear')) {
      const slot = btn.closest<HTMLElement>('.art-slot')!.dataset.slot as ArtSlot
      await removeArt(slot).catch(() => {})
      const next = { ...stored }
      delete next[slot]
      stored = next
      changed()
    } else if (btn.classList.contains('art-reset')) {
      await clearArt().catch(() => {})
      stored = {}
      changed()
    }
  })
  // close when tapping the backdrop
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close() })

  sync()
  return active()
}
