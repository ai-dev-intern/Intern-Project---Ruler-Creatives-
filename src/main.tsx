import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import AppRouter from '@/app/Router'
import { config } from '@/app/config'
import '@/styles/index.css'
import '@/liquidCursor'

document.title = config.name
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
)
