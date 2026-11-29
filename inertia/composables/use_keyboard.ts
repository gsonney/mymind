import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import type { useEditor } from './use_editor'

export type KeyCommand =
  | 'addChild'
  | 'addSibling'
  | 'edit'
  | 'remove'
  | 'toggleCollapse'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'moveUp'
  | 'moveDown'
  | 'undo'
  | 'redo'
  | 'saveVersion'
  | 'center'

/** Caractère tapé qui a déclenché l'édition (frappe = remplacement) ; consommé par NodeEditor. */
export const typedSeed = ref('')
/** Vrai quand le textarea de NodeEditor a le focus ; sinon les frappes sont mises en tampon dans `typedSeed`. */
export const editorFocused = ref(false)

type KeyLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'> & {
  code?: string
}

const isSingleChar = (key: string) => [...key].length === 1

export function keyToCommand(e: KeyLike): KeyCommand | null {
  const shortcut = (e.ctrlKey || e.metaKey) && !e.altKey
  if (shortcut) {
    if (e.code === 'Digit0' || e.code === 'Numpad0') return 'center'
    switch (e.key.toLowerCase()) {
      case 'z':
        return e.shiftKey ? 'redo' : 'undo'
      case 'y':
        return 'redo'
      case 's':
        return 'saveVersion'
      default:
        return null
    }
  }
  if (e.altKey) {
    // Alt+flèches : déplacer ; sinon caractère imprimable produit avec Alt / AltGr (Ctrl+Alt) / Option
    if (!e.ctrlKey && !e.metaKey) {
      if (e.key === 'ArrowUp') return 'moveUp'
      if (e.key === 'ArrowDown') return 'moveDown'
    }
    return !e.metaKey && e.key !== ' ' && isSingleChar(e.key) ? 'edit' : null
  }
  switch (e.key) {
    case 'Tab':
      return e.shiftKey ? null : 'addChild'
    case 'Enter':
      return 'addSibling'
    case 'F2':
      return 'edit'
    case 'Delete':
    case 'Backspace':
      return 'remove'
    case ' ':
      return 'toggleCollapse'
    case 'ArrowUp':
      return 'up'
    case 'ArrowDown':
      return 'down'
    case 'ArrowLeft':
      return 'left'
    case 'ArrowRight':
      return 'right'
  }
  return isSingleChar(e.key) ? 'edit' : null
}

// addSibling : sans preventDefault, le saut de ligne de Entrée tomberait dans le champ qui vient de naître.
const PREVENT = new Set<KeyCommand>([
  'addChild',
  'addSibling',
  'toggleCollapse',
  'up',
  'down',
  'left',
  'right',
  'moveUp',
  'moveDown',
  'saveVersion',
])
/** Commandes qui modifient la carte : inactives en mode lecture seule. */
const MUTATING = new Set<KeyCommand>([
  'addChild',
  'addSibling',
  'edit',
  'remove',
  'toggleCollapse',
  'moveUp',
  'moveDown',
  'undo',
  'redo',
  'saveVersion',
])

const FOREIGN =
  'button, a, summary, [role="dialog"], [role="menu"], dialog[open], input, textarea, select, [contenteditable]'

/** Les touches ne sont traitées que depuis le corps de la page ou l'intérieur du canevas, hors contrôles. */
export function shouldHandle(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true // document / window
  if (target.closest(FOREIGN)) return false
  return (
    target === document.body ||
    target === document.documentElement ||
    !!target.closest('.map-canvas')
  )
}

export function useKeyboard(
  editor: ReturnType<typeof useEditor>,
  handlers: { saveVersion(): void; center(): void; panned?: { readonly value: boolean } },
  opts: { disabled?: Ref<boolean> } = {}
): void {
  let spaceArmed = false
  const off = () => !!opts.disabled?.value

  function openForComposition() {
    const sel = editor.selection.value
    if (!sel || off()) return
    typedSeed.value = ''
    editor.startEdit(sel, true)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.defaultPrevented || !editor.doc.value || !shouldHandle(e.target)) return
    if (editor.editingId.value) {
      if (e.isComposing || e.keyCode === 229) return
      // frappes arrivées avant que le textarea ait le focus : tampon
      if (
        !editorFocused.value &&
        editor.editReplace.value &&
        keyToCommand(e) === 'edit' &&
        e.key !== 'F2'
      ) {
        e.preventDefault()
        typedSeed.value += e.key
      }
      return
    }
    if (
      e.key === 'Dead' ||
      e.key === 'Unidentified' ||
      e.key === 'Process' ||
      (e.keyCode === 229 && !keyToCommand(e))
    ) {
      // Chrome rapporte keyCode 229 pour les touches mortes et le début d'une composition IME ;
      // la touche morte démarre l'édition ; le navigateur la compose dans le textarea focalisé
      openForComposition()
      return
    }
    const cmd = keyToCommand(e)
    if (!cmd) return
    if (off() && MUTATING.has(cmd)) return
    if (PREVENT.has(cmd)) e.preventDefault()
    const sel = editor.selection.value
    switch (cmd) {
      case 'addChild':
        return editor.addChild()
      case 'addSibling':
        return editor.addSibling()
      case 'edit':
        if (!sel) return
        if (e.key === 'F2') return editor.startEdit(sel)
        e.preventDefault()
        typedSeed.value = e.key
        return editor.startEdit(sel, true)
      case 'remove':
        return e.repeat ? undefined : editor.remove()
      case 'toggleCollapse':
        e.preventDefault()
        spaceArmed = !e.repeat || spaceArmed // le repli se déclenche au keyup
        return
      case 'up':
      case 'down':
      case 'left':
      case 'right':
        return editor.navigate(cmd)
      case 'moveUp':
        return editor.moveSibling(-1)
      case 'moveDown':
        return editor.moveSibling(1)
      case 'undo':
        e.preventDefault()
        return editor.undo()
      case 'redo':
        e.preventDefault()
        return editor.redo()
      case 'saveVersion':
        return handlers.saveVersion()
      case 'center':
        e.preventDefault()
        return handlers.center()
    }
  }

  function onKeyUp(e: KeyboardEvent) {
    if (e.key !== ' ' || !spaceArmed) return
    spaceArmed = false
    if (editor.editingId.value || off() || !shouldHandle(e.target)) return
    if (handlers.panned?.value) return
    editor.toggleCollapse()
  }

  const onCompositionStart = (e: CompositionEvent) => {
    if (editor.editingId.value || !shouldHandle(e.target)) return
    openForComposition()
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('compositionstart', onCompositionStart)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('compositionstart', onCompositionStart)
  })
}
