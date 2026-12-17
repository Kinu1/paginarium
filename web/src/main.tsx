import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './styles.css'
import './app/lunar.css'
import { accountEntry } from './features/account/accountRoutes'
import { EmailAction, readEmailAction } from './features/account/EmailAction'

const url = new URL(location.href)
const isEmailAction = /^\/conta\/acao\/?$/.test(url.pathname)

if (!isEmailAction && accountEntry(url)) {
  // Old bookmarks must not initialize the workspace while requesting a public form.
  url.searchParams.delete('modo')
  location.replace('/' + url.search + url.hash)
} else {
  const App = lazy(() => import('./app/App'))
  const link = isEmailAction ? readEmailAction() : null
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {isEmailAction ? <EmailAction link={link} /> : <Suspense fallback={null}><App /></Suspense>}
    </StrictMode>,
  )
}
