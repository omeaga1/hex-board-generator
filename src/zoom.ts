/**
 * Pinch-zoom and pan for the board, plus the sideways swipe that deals a new one.
 *
 * Phones: two fingers pinch, one finger pans once zoomed in, double-tap zooms in or back out.
 * A swipe only counts when the board is at normal size and the whole gesture used one finger,
 * so pinching or panning never rerolls the board.
 * Desktop: ctrl/⌘ + wheel or a trackpad pinch zooms, drag pans when zoomed, double-click toggles.
 */
export interface Zoom { reset(animate?: boolean): void; zoomBy(f: number): void; readonly scale: number }

const MAX = 4
const TAP_ZOOM = 2.5

export function initZoom(viewport: HTMLElement, layer: HTMLElement, onSwipe: (dir: -1 | 1) => void, onChange: (scale: number) => void): Zoom {
  let s = 1, tx = 0, ty = 0

  const size = () => ({ w: viewport.clientWidth, h: layer.offsetHeight })
  function clamp() {
    s = Math.min(MAX, Math.max(1, s))
    const { w, h } = size()
    tx = Math.min(0, Math.max(w - w * s, tx))
    ty = Math.min(0, Math.max(h - h * s, ty))
    if (s === 1) tx = ty = 0
  }
  let lastScale = 1
  function apply(animate = false) {
    clamp()
    layer.style.transition = animate ? 'transform .25s ease' : ''
    layer.style.transform = s === 1 ? '' : `translate(${tx}px, ${ty}px) scale(${s})`
    viewport.classList.toggle('zoomed', s > 1)
    // While zoomed, one finger pans the board; at normal size it scrolls the page.
    viewport.style.touchAction = s > 1 ? 'none' : 'pan-y'
    if (s !== lastScale) { lastScale = s; onChange(s) }
  }
  /** Zoom to scale `next`, keeping the point (px, py) of the viewport fixed on screen. */
  function zoomAt(next: number, px: number, py: number, animate = false) {
    next = Math.min(MAX, Math.max(1, next))
    const cx = (px - tx) / s, cy = (py - ty) / s
    s = next
    tx = px - cx * s
    ty = py - cy * s
    apply(animate)
  }
  const local = (x: number, y: number) => { const r = viewport.getBoundingClientRect(); return { x: x - r.left, y: y - r.top } }

  // ---- touch ----
  let mode: 'none' | 'pan' | 'pinch' = 'none'
  let multi = false // this gesture has used two fingers at some point
  let x0 = 0, y0 = 0, t0 = 0, moved = 0
  let px0 = 0, py0 = 0, tx0 = 0, ty0 = 0, s0 = 1, d0 = 1, mid0 = { x: 0, y: 0 }
  let lastTap = 0, lastTapX = 0, lastTapY = 0

  const dist = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1
  function startPinch(e: TouchEvent) {
    const [a, b] = [e.touches[0], e.touches[1]]
    mode = 'pinch'; multi = true
    d0 = dist(a, b); s0 = s; tx0 = tx; ty0 = ty
    mid0 = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
    layer.style.willChange = 'transform'
  }
  function startPan(t: Touch) {
    mode = 'pan'
    px0 = t.clientX; py0 = t.clientY; tx0 = tx; ty0 = ty
  }

  viewport.addEventListener('touchstart', (e) => {
    if (e.touches.length >= 2) { startPinch(e); e.preventDefault(); return }
    const t = e.touches[0]
    multi = false; moved = 0
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now()
    startPan(t)
  }, { passive: false })

  viewport.addEventListener('touchmove', (e) => {
    if (mode === 'pinch' && e.touches.length >= 2) {
      e.preventDefault()
      const [a, b] = [e.touches[0], e.touches[1]]
      const mid = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
      const next = Math.min(MAX, Math.max(1, s0 * (dist(a, b) / d0)))
      const cx = (mid0.x - tx0) / s0, cy = (mid0.y - ty0) / s0
      s = next; tx = mid.x - cx * s; ty = mid.y - cy * s
      apply()
      return
    }
    const t = e.touches[0]
    moved = Math.max(moved, Math.hypot(t.clientX - x0, t.clientY - y0))
    if (mode === 'pan' && s > 1) {
      e.preventDefault()
      tx = tx0 + (t.clientX - px0); ty = ty0 + (t.clientY - py0)
      apply()
    }
  }, { passive: false })

  function end(e: TouchEvent) {
    if (e.touches.length === 1) { startPan(e.touches[0]); return } // lifted one finger of a pinch: keep panning
    if (e.touches.length > 1) return
    layer.style.willChange = ''
    const wasMulti = multi
    mode = 'none'; multi = false
    if (e.type === 'touchcancel' || wasMulti) return
    const t = e.changedTouches[0]
    const dx = t.clientX - x0, dy = t.clientY - y0, dt = Date.now() - t0
    if (s === 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 600) {
      onSwipe(dx < 0 ? -1 : 1)
      return
    }
    // double-tap: zoom in where tapped, or back out
    if (moved < 10 && dt < 300) {
      const now = Date.now()
      if (now - lastTap < 320 && Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY) < 30) {
        e.preventDefault()
        const p = local(t.clientX, t.clientY)
        if (s > 1) reset(true); else zoomAt(TAP_ZOOM, p.x, p.y, true)
        lastTap = 0
      } else { lastTap = now; lastTapX = t.clientX; lastTapY = t.clientY }
    }
  }
  viewport.addEventListener('touchend', end, { passive: false })
  viewport.addEventListener('touchcancel', end)
  // iOS Safari's own page pinch: keep it off the board so the board's zoom takes over.
  viewport.addEventListener('gesturestart', (e) => e.preventDefault())

  // ---- mouse / trackpad ----
  viewport.addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey) && s === 1) return // plain scroll wheel scrolls the page
    e.preventDefault()
    const p = local(e.clientX, e.clientY)
    if (e.ctrlKey || e.metaKey) zoomAt(s * Math.exp(-e.deltaY * 0.01), p.x, p.y)
    else { tx -= e.deltaX; ty -= e.deltaY; apply() }
  }, { passive: false })
  let drag: { x: number; y: number; tx: number; ty: number } | null = null
  viewport.addEventListener('mousedown', (e) => {
    if (s === 1 || e.button !== 0) return
    drag = { x: e.clientX, y: e.clientY, tx, ty }
    viewport.classList.add('dragging')
    e.preventDefault()
  })
  window.addEventListener('mousemove', (e) => {
    if (!drag) return
    tx = drag.tx + e.clientX - drag.x; ty = drag.ty + e.clientY - drag.y
    apply()
  })
  window.addEventListener('mouseup', () => { drag = null; viewport.classList.remove('dragging') })
  viewport.addEventListener('dblclick', (e) => {
    const p = local(e.clientX, e.clientY)
    if (s > 1) reset(true); else zoomAt(TAP_ZOOM, p.x, p.y, true)
  })
  window.addEventListener('resize', () => apply())

  function reset(animate = false) { s = 1; tx = ty = 0; apply(animate) }
  apply()
  return {
    reset,
    zoomBy(f: number) { const { w, h } = size(); zoomAt(s * f, w / 2, h / 2, true) },
    get scale() { return s },
  }
}
