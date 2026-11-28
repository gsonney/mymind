import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { useEditor } from './use_editor'

export type KeyCommand =
  | 'addChild' | 'addSibling' | 'edit' | 'remove' | 'toggleCollapse'
  | 'up' | 'down' | 'left' | 'right' | 'moveUp' | 'moveDown'
  | 'undo' | 'redo' | 'saveVersion' | 'center'

/** Caractère tapé qui a déclenché l'édition (frappe = remplacement) ; consommé par NodeEditor. */
export const typedSeed = ref('')

export function keyToCommand(
  e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>
): KeyCommand | null {
  const mod = e.ctrlKey || e.metaKey
  if (mod) {
    if (e.altKey) return null
    switch (e.key.toLowerCase()) {
      case 'z': return e.shiftKey ? 'redo' : 'undo'
      case 'y': return 'redo'
      case 's': return 'saveVersion'
      case '0': return 'center'
      default: return null
    }
  }
  if (e.altKey) {
    if (e.key === 'ArrowUp') return 'moveUp'
    if (e.key === 'ArrowDown') return 'moveDown'
    return null
  }
  switch (e.key) {
    case 'Tab': return e.shiftKey ? null : 'addChild'
    case 'Enter': return 'addSibling'
    case 'F2': return 'edit'
    case 'Delete':
    case 'Backspace': return 'remove'
    case ' ': return 'toggleCollapse'
    case 'ArrowUp': return 'up'
    case 'ArrowDown': return 'down'
    case 'ArrowLeft': return 'left'
    case 'ArrowRight': return 'right'
  }
  return e.key.length === 1 ? 'edit' : null
}

const PREVENT = new Set<KeyCommand>([
  'addChild', 'toggleCollapse', 'up', 'down', 'left', 'right', 'moveUp', 'moveDown', 'saveVersion',
])

const inField = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

export function useKeyboard(
  editor: ReturnType<typeof useEditor>,
  handlers: { saveVersion(): void; center(): void }
): void {
  function onKeyDown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing) return
    if (editor.editingId.value || inField(e.target)) return
    if (!editor.doc.value) return
    const cmd = keyToCommand(e)
    if (!cmd) return
    if (PREVENT.has(cmd)) e.preventDefault()
    const sel = editor.selection.value
    switch (cmd) {
      case 'addChild': return editor.addChild()
      case 'addSibling': return editor.addSibling()
      case 'edit':
        if (!sel) return
        if (e.key === 'F2') return editor.startEdit(sel)
        e.preventDefault()
        typedSeed.value = e.key
        return editor.startEdit(sel, true)
      case 'remove': return editor.remove()
      case 'toggleCollapse': return e.repeat ? undefined : editor.toggleCollapse()
      case 'up': case 'down': case 'left': case 'right': return editor.navigate(cmd)
      case 'moveUp': return editor.moveSibling(-1)
      case 'moveDown': return editor.moveSibling(1)
      case 'undo': e.preventDefault(); return editor.undo()
      case 'redo': e.preventDefault(); return editor.redo()
      case 'saveVersion': return handlers.saveVersion()
      case 'center': e.preventDefault(); return handlers.center()
    }
  }
  onMounted(() => window.addEventListener('keydown', onKeyDown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))
}
