import { describe, expect, it } from 'vitest'
import { keyToCommand } from './use_keyboard'

const k = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) =>
  keyToCommand({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods })

describe('keyToCommand', () => {
  it('Tab crée un enfant, Entrée un frère, F2 édite', () => {
    expect(k('Tab')).toBe('addChild')
    expect(k('Enter')).toBe('addSibling')
    expect(k('F2')).toBe('edit')
  })
  it('un caractère imprimable édite avec remplacement', () => {
    expect(k('a')).toBe('edit')
    expect(k('É', { shiftKey: true })).toBe('edit')
    expect(k('7')).toBe('edit')
  })
  it('suppression, repli, flèches', () => {
    expect(k('Delete')).toBe('remove')
    expect(k('Backspace')).toBe('remove')
    expect(k(' ')).toBe('toggleCollapse')
    expect(k('ArrowUp')).toBe('up')
    expect(k('ArrowDown')).toBe('down')
    expect(k('ArrowLeft')).toBe('left')
    expect(k('ArrowRight')).toBe('right')
  })
  it('Alt+haut/bas déplacent parmi les frères', () => {
    expect(k('ArrowUp', { altKey: true })).toBe('moveUp')
    expect(k('ArrowDown', { altKey: true })).toBe('moveDown')
  })
  it('Ctrl et Cmd sont équivalents', () => {
    expect(k('z', { metaKey: true })).toBe('undo')
    expect(k('z', { ctrlKey: true })).toBe('undo')
    expect(k('y', { ctrlKey: true })).toBe('redo')
    expect(k('z', { ctrlKey: true, shiftKey: true })).toBe('redo')
    expect(k('Z', { metaKey: true, shiftKey: true })).toBe('redo')
    expect(k('s', { metaKey: true })).toBe('saveVersion')
    expect(k('0', { ctrlKey: true })).toBe('center')
  })
  it('ignore les autres combinaisons', () => {
    expect(k('c', { ctrlKey: true })).toBeNull()
    expect(k('a', { altKey: true })).toBeNull()
    expect(k('Escape')).toBeNull()
    expect(k('Shift')).toBeNull()
  })
})
