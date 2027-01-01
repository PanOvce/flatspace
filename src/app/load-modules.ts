import { createInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { FlatspaceModule } from '@/contracts'
import { moduleContext } from '@/core'

// Every folder with a module.ts is part of the app. Nothing has to be listed here.
const modules = import.meta.glob<FlatspaceModule>(['../*/module.ts', '../features/*/module.ts'], {
  eager: true,
  import: 'default',
})
const texts = import.meta.glob<Record<string, unknown>>(
  ['../*/locales/*.json', '../features/*/locales/*.json'],
  { eager: true, import: 'default' },
)

export const moduleList = Object.entries(modules).map(([path, module]) => ({
  folder: path.replace(/^\.\.\/|\/module\.ts$/g, ''),
  module,
}))

export function loadModules() {
  for (const { module } of moduleList) module.setup(moduleContext)
}

export function createTranslations() {
  const i18n = createInstance({
    fallbackLng: 'en',
    lng: 'en',
    interpolation: { escapeValue: false },
  })
  i18n.use(initReactI18next)
  const ready = i18n.init({ resources: {}, initAsync: false })
  for (const [path, strings] of Object.entries(texts)) {
    const [, namespace, language] = path.match(/([^/]+)\/locales\/([^/]+)\.json$/) ?? []
    if (namespace && language) i18n.addResourceBundle(language, namespace, strings)
  }
  return { i18n, ready }
}
