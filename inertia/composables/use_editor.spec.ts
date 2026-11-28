import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type MapApi } from '~/lib/api'
import { newMapDocument, type MapDocument } from '#shared/map_document'
import { findNode } from '~/lib/tree'
import { useEditor } from './use_editor'

const widthOf = () => 50

interface FakeApi extends MapApi {
  saves: { slug: string; doc: MapDocument; expectedHash: string | null }[]
  docs: Map<string, MapDocument>
  hold: boolean
  release(): void
  failWith: ApiError | null
}

function fakeApi(): FakeApi {
  let counter = 0
  let waiting: (() => void)[] = []
  const api: any = {
    saves: [],
    docs: new Map<string, MapDocument>([
      ['a', newMapDocument('A')],
      ['b', newMapDocument('B')],
    ]),
    hold: false,
    failWith: null,
    release() {
      const pending = waiting
      waiting = []
      pending.forEach((fn) => fn())
    },
    async get(slug: string) {
      return { doc: api.docs.get(slug)!, hash: `h-${slug}-0` }
    },
    async save(slug: string, doc: MapDocument, expectedHash: string | null) {
      api.saves.push({ slug, doc, expectedHash })
      if (api.hold) await new Promise<void>((resolve) => waiting.push(resolve))
      if (api.failWith) throw api.failWith
      api.docs.set(slug, doc)
      return { hash: `h-${slug}-${++counter}`, doc }
    },
  }
  return api as FakeApi
}

async function opened(slug = 'a') {
  const api = fakeApi()
  const ed = useEditor(api, widthOf, { debounceMs: 800 })
  await ed.open(slug)
  return { api, ed }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useEditor', () => {
  it('addChild + commitEdit + undo : nœud absent, sélection d’origine ; redo le remet', async () => {
    const { ed } = await opened()
    const rootId = ed.doc.value!.root.id
    ed.addChild()
    const newId = ed.editingId.value!
    expect(newId).toBeTruthy()
    ed.commitEdit('x')
    expect(findNode(ed.doc.value!.root, newId)?.text).toBe('x')
    expect(ed.canUndo.value).toBe(true)
    ed.undo()
    expect(findNode(ed.doc.value!.root, newId)).toBeNull()
    expect(ed.selection.value).toBe(rootId)
    expect(ed.canRedo.value).toBe(true)
    ed.redo()
    expect(findNode(ed.doc.value!.root, newId)?.text).toBe('x')
  })

  it('commitEdit sans changement n’empile rien', async () => {
    const { ed } = await opened()
    ed.startEdit(ed.doc.value!.root.id)
    ed.commitEdit(ed.doc.value!.root.text)
    expect(ed.canUndo.value).toBe(false)
    expect(ed.saveState.value).toBe('saved')
  })

  it('commitEdit("") sur un nœud créé le supprime sans étape d’annulation', async () => {
    const { ed } = await opened()
    ed.addChild()
    const id = ed.editingId.value!
    ed.commitEdit('')
    expect(findNode(ed.doc.value!.root, id)).toBeNull()
    expect(ed.canUndo.value).toBe(false)
    expect(ed.canRedo.value).toBe(false)
    expect(ed.editingId.value).toBeNull()
  })

  it('trois modifications rapides donnent une seule sauvegarde après 800 ms', async () => {
    const { api, ed } = await opened()
    ed.addChild()
    ed.commitEdit('1')
    ed.addChild()
    ed.commitEdit('2')
    ed.rename('Nouveau')
    expect(ed.saveState.value).toBe('pending')
    await vi.advanceTimersByTimeAsync(799)
    expect(api.saves).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(api.saves).toHaveLength(1)
    expect(api.saves[0].doc.title).toBe('Nouveau')
    expect(api.saves[0].expectedHash).toBe('h-a-0')
    await vi.advanceTimersByTimeAsync(0)
    expect(ed.saveState.value).toBe('saved')
  })

  it('une modification pendant une sauvegarde en vol déclenche une seconde sauvegarde', async () => {
    const { api, ed } = await opened()
    api.hold = true
    ed.rename('Un')
    await vi.advanceTimersByTimeAsync(800)
    expect(api.saves).toHaveLength(1)
    expect(ed.saveState.value).toBe('saving')
    ed.rename('Deux')
    await vi.advanceTimersByTimeAsync(2000)
    expect(api.saves).toHaveLength(1)
    api.hold = false
    api.release()
    await vi.advanceTimersByTimeAsync(0)
    expect(api.saves).toHaveLength(2)
    expect(api.saves[1].doc.title).toBe('Deux')
    expect(api.saves[1].expectedHash).toBe('h-a-1')
    await vi.advanceTimersByTimeAsync(0)
    expect(ed.saveState.value).toBe('saved')
  })

  it('modification sur A puis open(B) : sauvegarde vers A avant le chargement de B', async () => {
    const { api, ed } = await opened('a')
    ed.rename('A modifiée')
    await ed.open('b')
    expect(api.saves).toHaveLength(1)
    expect(api.saves[0].slug).toBe('a')
    expect(ed.slug.value).toBe('b')
    expect(ed.doc.value!.title).toBe('B')
    await vi.advanceTimersByTimeAsync(5000)
    expect(api.saves).toHaveLength(1)
    expect(api.docs.get('b')!.title).toBe('B')
  })

  it('409 : conflict ; keep renvoie avec expectedHash null ; reload recharge', async () => {
    const { api, ed } = await opened()
    api.failWith = new ApiError(409, { error: 'conflict', hash: 'zzz' })
    ed.rename('Local')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveState.value).toBe('conflict')
    ed.rename('Local 2')
    await vi.advanceTimersByTimeAsync(5000)
    expect(api.saves).toHaveLength(1)

    api.failWith = null
    await ed.resolveConflict('keep')
    expect(api.saves).toHaveLength(2)
    expect(api.saves[1].expectedHash).toBeNull()
    expect(api.saves[1].doc.title).toBe('Local 2')
    expect(ed.saveState.value).toBe('saved')

    api.failWith = new ApiError(409, { error: 'conflict', hash: 'yyy' })
    ed.rename('Encore')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveState.value).toBe('conflict')
    api.docs.set('a', newMapDocument('Serveur'))
    await ed.resolveConflict('reload')
    expect(ed.doc.value!.title).toBe('Serveur')
    expect(ed.saveState.value).toBe('saved')
    expect(ed.canUndo.value).toBe(false)
  })

  it('remove sur le nœud en cours d’édition : editingId nul, sélection valide', async () => {
    const { ed } = await opened()
    ed.addChild()
    ed.commitEdit('enfant')
    const id = ed.selection.value!
    ed.startEdit(id)
    ed.remove()
    expect(ed.editingId.value).toBeNull()
    expect(findNode(ed.doc.value!.root, ed.selection.value!)).not.toBeNull()
    expect(findNode(ed.doc.value!.root, id)).toBeNull()
  })

  it('piles d’annulation séparées pour A et B', async () => {
    const { ed } = await opened('a')
    ed.rename('A2')
    expect(ed.canUndo.value).toBe(true)
    await ed.open('b')
    expect(ed.canUndo.value).toBe(false)
    ed.rename('B2')
    await ed.open('a')
    expect(ed.canUndo.value).toBe(true)
    ed.undo()
    expect(ed.doc.value!.title).toBe('A')
    expect(ed.canUndo.value).toBe(false)
    await ed.open('b')
    expect(ed.canUndo.value).toBe(true)
  })
})
