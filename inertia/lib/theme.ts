import { ref, type Ref } from 'vue'
import type { ThemeName } from './palette'

const KEY = 'mymind.theme'
const theme = ref<ThemeName>('nuit')
let initialized = false

function initial(): ThemeName {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'nuit' || saved === 'jour') return saved
  } catch {
    // stockage indisponible
  }
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'jour' : 'nuit'
  } catch {
    return 'nuit'
  }
}

function apply(value: ThemeName) {
  document.documentElement.dataset.theme = value
}

/** Réinitialise le singleton (tests uniquement). */
export function __resetThemeForTests() {
  initialized = false
  theme.value = 'nuit'
}

export function useTheme(): { theme: Ref<ThemeName>; toggle(): void } {
  if (!initialized) {
    initialized = true
    theme.value = initial()
    apply(theme.value)
  }
  function toggle() {
    theme.value = theme.value === 'nuit' ? 'jour' : 'nuit'
    apply(theme.value)
    try {
      localStorage.setItem(KEY, theme.value)
    } catch {
      // stockage indisponible
    }
  }
  return { theme, toggle }
}
