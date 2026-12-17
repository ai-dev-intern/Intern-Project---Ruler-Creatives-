import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import AppRouter from '@/app/Router'
import { config } from '@/app/config'
import '@/styles/index.css'
import '@/styles/liquid-buttons.css'

const glassMotion = window.matchMedia(
  '(any-hover: hover) and (prefers-reduced-motion: no-preference)',
)

document.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !glassMotion.matches || !(event.target instanceof Element))
    return
  const button = event.target.closest<HTMLElement>('button, .button')
  if (!button || button.matches(':disabled, [aria-disabled="true"]')) return

  const bounds = button.getBoundingClientRect()
  button.style.setProperty('--glass-x', event.clientX - bounds.left + 'px')
  button.style.setProperty('--glass-y', event.clientY - bounds.top + 'px')
})

document.title = config.name
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
)
