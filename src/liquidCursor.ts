import '@/styles/liquid-buttons.css'

const motion = matchMedia('(any-hover: hover) and (prefers-reduced-motion: no-preference)')
const lens = document.createElement('div')
lens.className = 'liquid-cursor'
lens.setAttribute('aria-hidden', 'true')
document.body.append(lens)

function hideLens() {
  lens.classList.remove('visible', 'pressed')
}

function trackPointer(event: PointerEvent) {
  const button = event.target instanceof Element && event.target.closest('button, .button')
  if (
    !motion.matches ||
    event.pointerType === 'touch' ||
    !button ||
    button.matches(':disabled, [aria-disabled="true"]')
  ) {
    hideLens()
    return
  }

  // Start at the entry point so the lens never sweeps across unrelated controls.
  if (!lens.classList.contains('visible')) {
    lens.style.transitionProperty = 'opacity'
    lens.style.translate = event.clientX + 'px ' + event.clientY + 'px'
    lens.getBoundingClientRect()
    lens.style.removeProperty('transition-property')
    lens.classList.add('visible')
  } else {
    lens.style.translate = event.clientX + 'px ' + event.clientY + 'px'
  }
  lens.classList.toggle('pressed', event.buttons === 1)
}

document.addEventListener('pointermove', trackPointer)
document.addEventListener('pointerdown', trackPointer)
document.addEventListener('pointerup', trackPointer)
document.addEventListener('pointercancel', hideLens)
document.documentElement.addEventListener('pointerleave', hideLens)
document.addEventListener('scroll', hideLens, true)
window.addEventListener('blur', hideLens)
motion.addEventListener('change', hideLens)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    lens.remove()
    document.removeEventListener('pointermove', trackPointer)
    document.removeEventListener('pointerdown', trackPointer)
    document.removeEventListener('pointerup', trackPointer)
    document.removeEventListener('pointercancel', hideLens)
    document.documentElement.removeEventListener('pointerleave', hideLens)
    document.removeEventListener('scroll', hideLens, true)
    window.removeEventListener('blur', hideLens)
    motion.removeEventListener('change', hideLens)
  })
}
