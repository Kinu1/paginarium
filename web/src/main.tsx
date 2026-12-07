import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './styles.css'
import './app/lunar.css'
import App from './app/App'
import { EmailAction, readEmailAction } from './features/account/EmailAction'

const isEmailAction = /^\/conta\/acao\/?$/.test(location.pathname)
const emailAction = isEmailAction ? readEmailAction() : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isEmailAction ? <EmailAction link={emailAction} /> : <App />}
  </StrictMode>,
)
