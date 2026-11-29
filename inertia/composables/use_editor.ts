import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import type { MapDocument } from '#shared/map_document'
import { ApiError, type MapApi } from '~/lib/api'
import { History, type Snapshot } from '~/lib/history'
import { layoutMap, lighterSide, type LayoutResult } from '~/lib/layout'
import type { WidthOf } from '~/lib/text_measure'
import * as tree from '~/lib/tree'
import type { Dir, MoveTarget } from '~/lib/tree'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error' | 'conflict'

interface SaveJob {
  slug: string
  doc: MapDocument
}

const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 60000
const KEEPALIVE_MAX_BYTES = 60000

/** Titres donnés à la création : tant qu'ils sont inchangés, le texte de la racine les remplace. */
const DEFAULT_TITLES = new Set(['Nouvelle carte', 'Ma première carte'])

export class UnsavedChangesError extends Error {
  constructor() {
    super('La carte contient des modifications non enregistrées.')
    this.name = 'UnsavedChangesError'
  }
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const body = error.body as { message?: unknown } | null
    if (error.status >= 500) return 'Le serveur a rencontré une erreur. Nouvel essai en cours.'
    if (body && typeof body === 'object' && typeof body.message === 'string') return body.message
    return 'La carte n’a pas pu être enregistrée.'
  }
  return 'Connexion impossible. Nouvel essai en cours.'
}

export function useEditor(api: MapApi, widthOf: WidthOf, opts: { debounceMs?: number } = {}) {
  const debounceMs = opts.debounceMs ?? 800

  const slug = ref<string | null>(null)
  const doc = shallowRef<MapDocument | null>(null)
  const selection = ref<string | null>(null)
  const editingId = ref<string | null>(null)
  const editReplace = ref(false)
  const saveState = ref<SaveState>('saved')
  const saveError = ref<string | null>(null)
  const saveRetrying = ref(false)
  const canUndo = ref(false)
  const canRedo = ref(false)

  const layout: ComputedRef<LayoutResult | null> = computed(() =>
    doc.value ? layoutMap(doc.value, widthOf) : null
  )

  const histories = new Map<string, History>()
  const hashes = new Map<string, string | null>()
  // Nœud créé à l'instant et en cours de saisie : l'étape d'annulation n'est
  // empilée qu'à la validation d'un texte non vide.
  let creating: { id: string; before: Snapshot } | null = null

  let pending: SaveJob | null = null
  let inflight: Promise<void> | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let failures = 0

  // Relit l'état à chaque appel : évite le rétrécissement de type de TypeScript
  // après les affectations synchrones, alors que l'état change pendant les await.
  function currentState(): SaveState {
    return saveState.value
  }

  function history(): History | null {
    return slug.value ? (histories.get(slug.value) ?? null) : null
  }

  function syncHistory() {
    const h = history()
    canUndo.value = h?.canUndo ?? false
    canRedo.value = h?.canRedo ?? false
  }

  // --- Sauvegarde -----------------------------------------------------------

  function clearTimer() {
    if (timer) clearTimeout(timer)
    timer = null
  }

  function schedule(ms: number) {
    clearTimer()
    timer = setTimeout(() => {
      timer = null
      void run()
    }, ms)
  }

  function markDirty() {
    if (!slug.value || !doc.value) return
    pending = { slug: slug.value, doc: doc.value }
    if (saveState.value === 'conflict') return
    failures = 0
    saveError.value = null
    saveRetrying.value = false
    saveState.value = inflight ? 'saving' : 'pending'
    if (!inflight) schedule(debounceMs)
  }

  async function run(): Promise<void> {
    if (inflight || !pending || saveState.value === 'conflict') return
    const job = pending
    pending = null
    saveState.value = 'saving'
    inflight = (async () => {
      try {
        const result = await api.save(job.slug, job.doc, hashes.get(job.slug) ?? null)
        hashes.set(job.slug, result.hash)
        failures = 0
        saveError.value = null
        saveRetrying.value = false
        saveState.value = pending ? 'pending' : 'saved'
      } catch (error) {
        pending = pending ?? job
        // 409 : modifiée ailleurs ; 404 : supprimée hors de l'application pendant l'édition.
        if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
          saveRetrying.value = false
          saveState.value = 'conflict'
        } else {
          saveState.value = 'error'
          saveError.value = describeError(error)
          const retryable = !(error instanceof ApiError) || error.status >= 500
          saveRetrying.value = retryable
          if (retryable) {
            failures += 1
            schedule(Math.min(RETRY_BASE_MS * 2 ** (failures - 1), RETRY_MAX_MS))
          }
        }
      }
    })()
    await inflight
    inflight = null
    if (pending && currentState() === 'pending') await run()
  }

  async function flush(): Promise<void> {
    clearTimer()
    while (inflight || pending) {
      if (saveState.value === 'conflict') return
      if (inflight) await inflight
      else await run()
      if (currentState() === 'error' || currentState() === 'conflict') return
    }
  }

  async function resolveConflict(mode: 'reload' | 'keep'): Promise<void> {
    if (saveState.value !== 'conflict') return
    const target = pending?.slug ?? slug.value
    if (!target) return
    if (mode === 'keep') {
      hashes.set(target, null)
      saveState.value = 'pending'
      await flush()
      return
    }
    // Si la carte a disparu (404), l'erreur remonte et l'état « conflit » reste affiché.
    const loaded = await api.get(target)
    pending = null
    saveError.value = null
    hashes.set(target, loaded.hash)
    histories.get(target)?.clear()
    if (slug.value === target) {
      doc.value = loaded.doc
      selection.value = loaded.doc.root.id
      editingId.value = null
      creating = null
    }
    saveState.value = 'saved'
    syncHistory()
  }

  // --- Ouverture ------------------------------------------------------------

  async function open(next: string, options: { discard?: boolean } = {}): Promise<void> {
    await flush()
    if (pending && !options.discard) throw new UnsavedChangesError()
    const loaded = await api.get(next)
    // Une modification faite pendant le chargement cible encore la carte
    // quittée : on l'enregistre avant de changer de carte.
    await flush()
    if (pending && !options.discard) throw new UnsavedChangesError()
    pending = null
    clearTimer()
    failures = 0
    saveError.value = null
    slug.value = next
    doc.value = loaded.doc
    const known = hashes.get(next)
    hashes.set(next, loaded.hash)
    const stack = histories.get(next)
    if (!stack) histories.set(next, new History())
    else if (known !== undefined && known !== loaded.hash) stack.clear()
    selection.value = loaded.doc.root.id
    editingId.value = null
    creating = null
    saveState.value = 'saved'
    syncHistory()
  }

  // --- Modifications --------------------------------------------------------

  function validSelection(next: MapDocument, id: string | null): string {
    return id && tree.findNode(next.root, id) ? id : next.root.id
  }

  function commitCreating() {
    if (!creating) return
    history()?.push(creating.before)
    creating = null
  }

  /** Applique un nouveau doc en empilant l'état précédent. */
  function apply(next: MapDocument, nextSelection?: string): boolean {
    const current = doc.value
    if (!current || next === current) return false
    commitCreating()
    history()?.push({ doc: current, selection: selection.value })
    doc.value = next
    selection.value = validSelection(next, nextSelection ?? selection.value)
    syncHistory()
    markDirty()
    return true
  }

  function select(id: string) {
    if (doc.value && tree.findNode(doc.value.root, id)) selection.value = id
  }

  function startEdit(id: string, replace = false) {
    if (!doc.value || !tree.findNode(doc.value.root, id)) return
    selection.value = id
    editingId.value = id
    editReplace.value = replace
  }

  function commitEdit(text: string) {
    const id = editingId.value
    if (!id || !doc.value) return
    editingId.value = null
    if (creating?.id === id) {
      if (text.trim() === '') {
        const { before } = creating
        creating = null
        doc.value = before.doc
        selection.value = validSelection(before.doc, before.selection)
        markDirty()
        return
      }
      commitCreating()
      doc.value = tree.setText(doc.value, id, text)
      syncHistory()
      markDirty()
      return
    }
    const node = tree.findNode(doc.value.root, id)
    if (!node || node.text === text) return
    let next = tree.setText(doc.value, id, text)
    const title = text.trim()
    if (id === next.root.id && title !== '' && DEFAULT_TITLES.has(next.title)) {
      next = { ...next, title }
    }
    apply(next)
  }

  function cancelEdit() {
    const id = editingId.value
    if (!id) return
    if (creating?.id === id) return commitEdit('')
    editingId.value = null
  }

  function startCreate(result: { doc: MapDocument; id: string }) {
    if (!doc.value || result.doc === doc.value) return
    commitCreating()
    creating = { id: result.id, before: { doc: doc.value, selection: selection.value } }
    doc.value = result.doc
    markDirty()
    startEdit(result.id, true)
  }

  function addChild() {
    if (!doc.value || !selection.value) return
    const parentId = selection.value
    const side = parentId === doc.value.root.id ? lighterSide(doc.value, widthOf) : undefined
    startCreate(tree.addChild(doc.value, parentId, side))
  }

  function addSibling() {
    if (!doc.value || !selection.value) return
    const isRoot = selection.value === doc.value.root.id
    startCreate(
      isRoot
        ? tree.addChild(doc.value, selection.value, lighterSide(doc.value, widthOf))
        : tree.addSibling(doc.value, selection.value)
    )
  }

  function remove() {
    if (!doc.value || !selection.value) return
    if (creating && creating.id === selection.value) {
      commitEdit('')
      return
    }
    const result = tree.removeNode(doc.value, selection.value)
    editingId.value = null
    creating = null
    apply(result.doc, result.selection)
  }

  function toggleCollapse() {
    if (doc.value && selection.value) apply(tree.toggleCollapse(doc.value, selection.value))
  }

  function moveSibling(delta: -1 | 1) {
    if (doc.value && selection.value) apply(tree.moveSibling(doc.value, selection.value, delta))
  }

  function moveNode(id: string, target: MoveTarget) {
    if (doc.value) apply(tree.moveNode(doc.value, id, target))
  }

  function navigate(dir: Dir) {
    if (doc.value && selection.value)
      selection.value = tree.navigate(doc.value, selection.value, dir)
  }

  function travel(direction: 'undo' | 'redo') {
    const h = history()
    if (!h || !doc.value) return
    commitCreating()
    editingId.value = null
    const snapshot = h[direction]({ doc: doc.value, selection: selection.value })
    if (!snapshot) return
    doc.value = snapshot.doc
    selection.value = validSelection(snapshot.doc, snapshot.selection)
    syncHistory()
    markDirty()
  }

  const undo = () => travel('undo')
  const redo = () => travel('redo')

  function restore(restored: MapDocument) {
    apply(restored)
  }

  function rename(title: string) {
    const current = doc.value
    if (!current || current.title === title) return
    const root =
      current.root.text === current.title ? { ...current.root, text: title } : current.root
    apply({ ...current, title, root })
  }

  // --- Fermeture de page ----------------------------------------------------

  function onBeforeUnload(event: BeforeUnloadEvent) {
    const state = saveState.value
    const unsaved = !!pending || !!inflight || state === 'error' || state === 'conflict'
    if (!unsaved) return
    event.preventDefault()
    event.returnValue = ''
    if (pending && !inflight && state !== 'conflict' && state !== 'error') {
      const job = pending
      const hash = hashes.get(job.slug) ?? null
      const size = new TextEncoder().encode(
        JSON.stringify({ doc: job.doc, expectedHash: hash })
      ).length
      if (size < KEEPALIVE_MAX_BYTES) {
        // Le debounce ne doit pas relancer une seconde sauvegarde du même job (empreinte périmée).
        clearTimer()
        void api
          .save(job.slug, job.doc, hash, { keepalive: true })
          .then((result) => {
            // Si l'utilisateur reste sur la page, l'empreinte doit suivre, sinon faux conflit.
            hashes.set(job.slug, result.hash)
            if (pending === job) {
              pending = null
              if (!inflight && saveState.value === 'pending') saveState.value = 'saved'
            }
          })
          .catch(() => {
            // Échec : le job reste à enregistrer, on reprogramme la sauvegarde normale.
            if (pending === job && !inflight && !timer) schedule(debounceMs)
          })
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onBeforeUnload)
    if (getCurrentScope()) {
      onScopeDispose(() => {
        window.removeEventListener('beforeunload', onBeforeUnload)
        clearTimer()
      })
    }
  }

  return {
    slug: slug as Ref<string | null>,
    doc: doc as Ref<MapDocument | null>,
    selection,
    editingId,
    editReplace,
    saveState,
    saveError,
    saveRetrying,
    layout,
    canUndo,
    canRedo,
    open,
    flush,
    select,
    startEdit,
    commitEdit,
    cancelEdit,
    addChild,
    addSibling,
    remove,
    toggleCollapse,
    moveSibling,
    moveNode,
    navigate,
    undo,
    redo,
    restore,
    rename,
    resolveConflict,
  }
}
