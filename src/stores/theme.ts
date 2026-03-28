import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'

export type Theme = 'light' | 'dark' | 'system'

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<Theme>('dark')
  const systemTheme = ref<'light' | 'dark'>('dark')

  const actualTheme = computed<'light' | 'dark'>(() => {
    return theme.value === 'system' ? systemTheme.value : theme.value
  })

  const isDark = computed(() => actualTheme.value === 'dark')

  function updateSystemTheme() {
    systemTheme.value = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }

  function applyTheme(t: 'light' | 'dark') {
    const root = document.documentElement
    root.classList.remove('light', 'dark')
    root.classList.add(t)
    root.setAttribute('data-theme', t)
  }

  function setTheme(newTheme: Theme) {
    theme.value = newTheme
    localStorage.setItem('theme', newTheme)
  }

  function toggleTheme() {
    switch (theme.value) {
      case 'light': setTheme('dark'); break
      case 'dark': setTheme('system'); break
      case 'system': setTheme('light'); break
    }
  }

  // Watch actualTheme and apply to DOM
  watch(actualTheme, (t) => applyTheme(t), { immediate: true })

  // Init
  let mediaQuery: MediaQueryList | null = null

  function init() {
    const saved = localStorage.getItem('theme') as Theme
    if (saved && ['light', 'dark', 'system'].includes(saved)) {
      theme.value = saved
    }
    updateSystemTheme()
    applyTheme(actualTheme.value)

    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaQuery.addEventListener('change', updateSystemTheme)
  }

  function cleanup() {
    if (mediaQuery) {
      mediaQuery.removeEventListener('change', updateSystemTheme)
    }
  }

  return { theme, actualTheme, isDark, setTheme, toggleTheme, init, cleanup }
})
