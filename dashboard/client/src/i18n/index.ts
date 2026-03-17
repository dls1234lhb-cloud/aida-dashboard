import { createI18n } from 'vue-i18n'
import zh from './zh'
import en from './en'

const savedLocale = typeof localStorage !== 'undefined' ? localStorage.getItem('aida-locale') : null

export const i18n = createI18n({
  legacy: false,
  locale: savedLocale || 'zh',
  fallbackLocale: 'en',
  messages: { zh, en },
})
