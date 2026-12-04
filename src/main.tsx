import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are bundled locally (no CDN). Each CSS file declares unicode-range subsets,
// so the browser only fetches the Latin/Cyrillic files it needs.
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/alegreya-sc/500.css'
import '@fontsource/alegreya-sc/700.css'
import '@fontsource/ibm-plex-sans-condensed/700.css'
import '@fontsource/cinzel/700.css' // numerals of the template preview picture only
import './ui/theme.css'
import './ui/app.css'
import { loadLanguage, tr } from './i18n'

// The dictionary is loaded before the interface modules: their labels are built when they load.
await loadLanguage()
document.title = tr("Редактор шаблонов Olden Era")
const { App } = await import('./ui/App')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Dev-only handle for debugging in the browser console.
if (import.meta.env.DEV) {
  import('./core/store').then(m => { (window as unknown as Record<string, unknown>).__oe = m.useEditor })
}
