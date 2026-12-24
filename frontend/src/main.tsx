import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import './index.css'
import App from './App.tsx'

// After a deploy, an open tab may ask for a page chunk that no longer exists. Reload once to get the new build.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('sau:reloaded') || 0)
  if (Date.now() - last < 60_000) return
  event.preventDefault()
  sessionStorage.setItem('sau:reloaded', String(Date.now()))
  window.location.reload()
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err: unknown) => console.warn('Service worker not registered:', err))
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </StrictMode>,
)
