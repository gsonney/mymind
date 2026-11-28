// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetThemeForTests, useTheme } from './theme'

function mockMatchMedia(light: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: light }))
  window.matchMedia = (() => ({ matches: light })) as unknown as typeof window.matchMedia
}

describe('useTheme', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    __resetThemeForTests()
    mockMatchMedia(false)
  })

  it('lit le thème stocké', () => {
    localStorage.setItem('mymind.theme', 'jour')
    const { theme } = useTheme()
    expect(theme.value).toBe('jour')
    expect(document.documentElement.dataset.theme).toBe('jour')
  })

  it('se rabat sur prefers-color-scheme', () => {
    mockMatchMedia(true)
    expect(useTheme().theme.value).toBe('jour')
    __resetThemeForTests()
    mockMatchMedia(false)
    expect(useTheme().theme.value).toBe('nuit')
  })

  it('toggle bascule, persiste et met à jour data-theme', () => {
    const { theme, toggle } = useTheme()
    expect(theme.value).toBe('nuit')
    toggle()
    expect(theme.value).toBe('jour')
    expect(document.documentElement.dataset.theme).toBe('jour')
    expect(localStorage.getItem('mymind.theme')).toBe('jour')
    toggle()
    expect(localStorage.getItem('mymind.theme')).toBe('nuit')
  })

  it('ne plante pas si localStorage lève', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqué')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqué')
    })
    const { theme, toggle } = useTheme()
    expect(theme.value).toBe('nuit')
    expect(() => toggle()).not.toThrow()
    expect(theme.value).toBe('jour')
    expect(document.documentElement.dataset.theme).toBe('jour')
  })
})
