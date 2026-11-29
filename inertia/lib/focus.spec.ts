import { afterEach, describe, expect, it } from 'vitest'
import { shouldHandle } from '~/composables/use_keyboard'
import { focusCanvas, shouldRefocusCanvas } from './focus'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('focus du canevas', () => {
  it('un clic souris sur un bouton redonne le focus ; le clavier non', () => {
    document.body.innerHTML = '<button id="b"><svg id="i"></svg></button><input id="t">'
    const icon = document.getElementById('i')!
    expect(shouldRefocusCanvas({ detail: 1, target: icon })).toBe(true)
    expect(shouldRefocusCanvas({ detail: 0, target: icon })).toBe(false)
    expect(shouldRefocusCanvas({ detail: 1, target: document.getElementById('t') })).toBe(false)
  })

  it('après un clic sur un bouton, le canevas focalisé laisse passer les raccourcis', () => {
    document.body.innerHTML =
      '<div class="map-canvas" tabindex="-1"></div><button id="b">x</button>'
    const button = document.getElementById('b')!
    button.focus()
    expect(shouldHandle(document.activeElement)).toBe(false)
    focusCanvas()
    expect(document.activeElement?.classList.contains('map-canvas')).toBe(true)
    expect(shouldHandle(document.activeElement)).toBe(true)
  })

  it('ne vole pas le focus à un champ de saisie', () => {
    document.body.innerHTML = '<div class="map-canvas" tabindex="-1"></div><input id="t">'
    document.getElementById('t')!.focus()
    focusCanvas()
    expect(document.activeElement?.id).toBe('t')
  })
})
