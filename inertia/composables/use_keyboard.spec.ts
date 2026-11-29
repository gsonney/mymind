import { describe, expect, it } from 'vitest'
import { createApp, defineComponent, h, ref, type Ref } from 'vue'
import { editorFocused, keyToCommand, shouldHandle, typedSeed, useKeyboard } from './use_keyboard'

const k = (
  key: string,
  mods: Partial<{
    ctrlKey: boolean
    metaKey: boolean
    shiftKey: boolean
    altKey: boolean
    code: string
  }> = {}
) => keyToCommand({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods })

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
    expect(k('à', { ctrlKey: true, code: 'Digit0' })).toBe('center')
    expect(k('0', { metaKey: true, code: 'Numpad0' })).toBe('center')
    expect(k('0', { ctrlKey: true })).toBeNull()
  })
  it('ignore les autres combinaisons', () => {
    expect(k('c', { ctrlKey: true })).toBeNull()
    expect(k('Enter', { altKey: true })).toBeNull()
    expect(k('Escape')).toBeNull()
    expect(k('Shift')).toBeNull()
  })
})

describe('caractères AltGr / non-BMP', () => {
  it('Alt, AltGr (Ctrl+Alt) et Option produisent des caractères', () => {
    expect(k('@', { ctrlKey: true, altKey: true })).toBe('edit')
    expect(k('å', { altKey: true })).toBe('edit')
    expect(k('€', { altKey: true })).toBe('edit')
    expect(k('😀')).toBe('edit')
    expect(k('Dead')).toBeNull()
  })
})

describe('shouldHandle', () => {
  it('corps de page et canevas oui ; boutons, liens, dialogues, champs non', () => {
    document.body.innerHTML = `<div class="map-canvas"><svg id="s"></svg><button id="zb"></button></div>
      <button id="b"></button><a id="a" href="#"></a><details><summary id="sm"></summary></details>
      <div role="dialog"><span id="d"></span></div><div role="menu"><i id="m"></i></div>
      <input id="i"><div id="other"></div>`
    const el = (id: string) => document.getElementById(id)
    expect(shouldHandle(document.body)).toBe(true)
    expect(shouldHandle(el('s'))).toBe(true)
    for (const id of ['zb', 'b', 'a', 'sm', 'd', 'm', 'i', 'other'])
      expect(shouldHandle(el(id))).toBe(false)
  })
})

function mount(
  editorOver: Record<string, unknown> = {},
  opts?: { disabled?: Ref<boolean> },
  panned = { value: false }
) {
  const calls: string[] = []
  const editor: any = {
    doc: ref({}),
    selection: ref('n1'),
    editingId: ref(null),
    editReplace: ref(false),
    toggleCollapse: () => calls.push('toggle'),
    remove: () => calls.push('remove'),
    startEdit: (id: string, r?: boolean) => {
      calls.push(`edit:${r ? 'r' : ''}`)
      editor.editingId.value = id
      editor.editReplace.value = !!r
    },
    ...editorOver,
  }
  const app = createApp(
    defineComponent({
      setup: () => (
        useKeyboard(editor, { saveVersion() {}, center() {}, panned }, opts),
        () => h('div')
      ),
    })
  )
  app.mount(document.createElement('div'))
  return { calls, editor, app }
}
const fire = (type: string, init: KeyboardEventInit & { repeat?: boolean }) => {
  const ev = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })
  document.body.dispatchEvent(ev)
  return ev
}

describe('useKeyboard', () => {
  it('Espace : repli au keyup, ignoré si pan ou répétition', () => {
    const panned = { value: false }
    const { calls, app } = mount({}, undefined, panned)
    fire('keydown', { key: ' ' })
    fire('keydown', { key: ' ', repeat: true })
    expect(calls).toEqual([])
    fire('keyup', { key: ' ' })
    expect(calls).toEqual(['toggle'])
    fire('keydown', { key: ' ' })
    panned.value = true
    fire('keyup', { key: ' ' })
    expect(calls).toEqual(['toggle'])
    app.unmount()
  })
  it("Suppr en répétition ne supprime qu'une fois", () => {
    const { calls, app } = mount()
    fire('keydown', { key: 'Delete' })
    fire('keydown', { key: 'Delete', repeat: true })
    expect(calls).toEqual(['remove'])
    app.unmount()
  })
  it("désactivé : pas d'édition, mais pas d'erreur", () => {
    const { calls, app } = mount({}, { disabled: ref(true) })
    fire('keydown', { key: 'a' })
    fire('keydown', { key: 'Delete' })
    expect(calls).toEqual([])
    app.unmount()
  })
  it("touche morte : ouvre l'éditeur en remplacement, sans graine", () => {
    typedSeed.value = 'x'
    const { calls, app } = mount()
    const ev = fire('keydown', { key: 'Dead' })
    expect(calls).toEqual(['edit:r'])
    expect(typedSeed.value).toBe('')
    expect(ev.defaultPrevented).toBe(false)
    app.unmount()
  })
  it("frappes avant le focus de l'éditeur : mises en tampon", () => {
    editorFocused.value = false
    const { calls, app } = mount()
    fire('keydown', { key: 'a' })
    fire('keydown', { key: 'b' })
    expect(calls).toEqual(['edit:r'])
    expect(typedSeed.value).toBe('ab')
    app.unmount()
  })
  it('ne gère pas les touches depuis un bouton', () => {
    const { calls, app } = mount()
    const b = document.createElement('button')
    document.body.appendChild(b)
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    b.dispatchEvent(ev)
    expect(calls).toEqual([])
    expect(ev.defaultPrevented).toBe(false)
    app.unmount()
  })
  it("touche morte avec keyCode 229 (Chrome) : ouvre l'éditeur", () => {
    const { calls, app } = mount()
    const ev = new KeyboardEvent('keydown', { key: 'Dead', bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'keyCode', { value: 229 })
    document.body.dispatchEvent(ev)
    expect(calls).toEqual(['edit:r'])
    app.unmount()
  })
  it('keyCode 229 pendant une édition : ignoré', () => {
    const { calls, editor, app } = mount()
    editor.editingId.value = 'n1'
    editorFocused.value = false
    const ev = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'keyCode', { value: 229 })
    document.body.dispatchEvent(ev)
    expect(calls).toEqual([])
    app.unmount()
  })
  it('contenteditable (toute valeur) est exclu', () => {
    document.body.innerHTML = '<div contenteditable="plaintext-only"><b id="ce"></b></div>'
    expect(shouldHandle(document.getElementById('ce'))).toBe(false)
  })
  it('keyCode 229 avec une vraie touche (Backspace) : commande normale', () => {
    const { calls, app } = mount()
    const ev = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'keyCode', { value: 229 })
    document.body.dispatchEvent(ev)
    expect(calls).toEqual(['remove'])
    app.unmount()
  })
})
