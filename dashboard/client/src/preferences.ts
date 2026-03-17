import { ref, watch } from 'vue'
import { defineStore } from 'pinia'

export const usePreferencesStore = defineStore('preferences', () => {
  const isDark = ref(localStorage.getItem('aida-theme') !== 'light')
  const locale = ref<'zh' | 'en'>((localStorage.getItem('aida-locale') as 'zh' | 'en') || 'zh')

  watch(isDark, (v) => {
    localStorage.setItem('aida-theme', v ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', v)
  }, { immediate: true })

  watch(locale, (v) => {
    localStorage.setItem('aida-locale', v)
    document.documentElement.lang = v === 'zh' ? 'zh-CN' : 'en'
  }, { immediate: true })

  function toggleTheme() { isDark.value = !isDark.value }
  function setLocale(l: 'zh' | 'en') { locale.value = l }

  return { isDark, locale, toggleTheme, setLocale }
})
