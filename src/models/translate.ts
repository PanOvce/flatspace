import { getI18n } from 'react-i18next'
import en from './locales/en.json'
export function t(key: keyof typeof en, count?: number) {
  return getI18n()?.t(`models:${key}`, { count }) ?? en[key].replace('{{count}}', String(count))
}
