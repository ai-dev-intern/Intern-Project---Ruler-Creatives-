import '@/styles/liquid-buttons.css'

const motion = matchMedia(
  '(any-hover: hover) and (prefers-reduced-motion: no-preference) and (forced-colors: none)',
)
const controller = new AbortController()
const options = { signal: controller.signal }
let active: HTMLElement | null = null
let bounds: DOMRect
const returning = new Map<HTMLElement, number>()

function clearGlass(button: HTMLElement) {
  clearTimeout(returning.get(button))
  returning.delete(button)
  delete button.dataset.glass
  for (const key of ['base', 'x', 'y', 'dx', 'dy', 'sx', 'sy']) {
    button.style.removeProperty('--glass-' + key)
  }
}

function release() {
  if (!active) return
  const button = active
  active = null
  button.dataset.glass = 'return'
  returning.set(
    button,
    window.setTimeout(() => clearGlass(button), 480),
  )
}

function trackPointer(event: PointerEvent) {
  const button =
    event.target instanceof Element && event.target.closest<HTMLElement>('button, .button')
  if (
    !motion.matches ||
    event.pointerType === 'touch' ||
    !button ||
    button.matches(':disabled, [aria-disabled="true"]')
  )
    return release()

  if (active !== button) {
    release()
    if (returning.has(button)) clearGlass(button)
    active = button
    // Measure once so the stretch doesn't feed back into pointer coordinates.
    bounds = button.getBoundingClientRect()
    button.style.setProperty('--glass-base', getComputedStyle(button).backgroundColor)
    button.dataset.glass = 'hover'
  }
  const offset = (v: number) => Math.max(-1, Math.min(1, v * 2 - 1))
  const x = offset((event.clientX - bounds.left) / Math.max(bounds.width, 1))
  const y = offset((event.clientY - bounds.top) / Math.max(bounds.height, 1))
  const style = button.style
  style.setProperty('--glass-x', 50 + x * 50 + '%')
  style.setProperty('--glass-y', 50 + y * 50 + '%')
  style.setProperty('--glass-dx', x * 3 + 'px')
  style.setProperty('--glass-dy', y * 2 + 'px')
  style.setProperty('--glass-sx', String(1.01 + Math.abs(x) * 0.035))
  style.setProperty('--glass-sy', String(1.01 + Math.abs(y) * 0.05))
}

document.addEventListener('pointerover', trackPointer, options)
document.addEventListener('pointermove', trackPointer, options)
document.addEventListener('pointercancel', release, options)
document.documentElement.addEventListener('pointerleave', release, options)
document.addEventListener('scroll', release, { ...options, capture: true })
window.addEventListener('blur', release, options)
motion.addEventListener('change', release, options)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    controller.abort()
    release()
    returning.forEach((_, button) => clearGlass(button))
  })
}
