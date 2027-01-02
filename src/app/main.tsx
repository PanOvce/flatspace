import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { service } from '@/core'
import { createTranslations, loadModules } from './load-modules'
import { endLoading } from './loading'
import { openProject } from './open-project'

loadModules()
const { i18n, ready } = createTranslations()
await Promise.all([ready, openProject(location.search)])

const root = document.getElementById('root')
if (!root) throw new Error('No #root in index.html')
const { Shell } = service('ui')
createRoot(root).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <Shell />
    </I18nextProvider>
  </StrictMode>,
)
// The first frame after this one has the app in it.
requestAnimationFrame(() => requestAnimationFrame(endLoading))
