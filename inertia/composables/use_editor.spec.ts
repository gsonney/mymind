import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type MapApi } from '~/lib/api'
import { newMapDocument, type MapDocument } from '#shared/map_document'
import { findNode } from '~/lib/tree'
import { UnsavedChangesError, useEditor } from './use_editor'

const widthOf = () => 50

interface FakeApi extends MapApi {
  saves: { slug: string; doc: MapDocument; expectedHash: string | null }[]
  docs: Map<string, MapDocument>
  hashes: Map<string, string>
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
    hashes: new Map<string, string>(),
    hold: false,
    failWith: null,
    release() {
      const pending = waiting
      waiting = []
      pending.forEach((fn) => fn())
    },
    async get(slug: string) {
      return { doc: api.docs.get(slug)!, hash: api.hashes.get(slug) ?? `h-${slug}-0` }
    },
    async save(slug: string, doc: MapDocument, expectedHash: string | null) {
      api.saves.push({ slug, doc, expectedHash })
      if (api.hold) await new Promise<void>((resolve) => waiting.push(resolve))
      if (api.failWith) throw api.failWith
      api.docs.set(slug, doc)
      const hash = `h-${slug}-${++counter}`
      api.hashes.set(slug, hash)
      return { hash, doc }
    },
  }
  return api as FakeApi
}

const scopes: ReturnType<typeof effectScope>[] = []

async function opened(slug = 'a') {
  const api = fakeApi()
  const scope = effectScope()
  scopes.push(scope)
  const ed = scope.run(() => useEditor(api, widthOf, { debounceMs: 800 }))!
  await ed.open(slug)
  return { api, ed }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop())
  vi.useRealTimers()
})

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

  it('404 au PUT : conflit ; keep recrée avec expectedHash null ; reload 404 remonte et garde le conflit', async () => {
    const { api, ed } = await opened()
    api.failWith = new ApiError(404, { error: 'not_found' })
    ed.rename('Local')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveState.value).toBe('conflict')
    expect(ed.saveRetrying.value).toBe(false)
    api.get = async () => {
      throw new ApiError(404, { error: 'not_found' })
    }
    await expect(ed.resolveConflict('reload')).rejects.toBeInstanceOf(ApiError)
    expect(ed.saveState.value).toBe('conflict')
    api.failWith = null
    await ed.resolveConflict('keep')
    expect(api.saves.at(-1)!.expectedHash).toBeNull()
    expect(ed.saveState.value).toBe('saved')
  })

  it('erreur 5xx : saveRetrying vrai ; 400 : faux', async () => {
    const { api, ed } = await opened()
    api.failWith = new ApiError(503, {})
    ed.rename('R')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveRetrying.value).toBe(true)
    api.failWith = new ApiError(400, { message: 'non' })
    ed.rename('R2')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveState.value).toBe('error')
    expect(ed.saveRetrying.value).toBe(false)
  })

  it('beforeunload : le keepalive réussi met à jour l’empreinte (pas de faux 409 si on reste)', async () => {
    const { api, ed } = await opened()
    const real = api.save.bind(api)
    api.save = async (s: string, d: MapDocument, h: string | null, o?: any) => {
      if (o?.keepalive) return { hash: 'keep-1', doc: d }
      return real(s, d, h)
    }
    ed.rename('Z')
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    await vi.advanceTimersByTimeAsync(0)
    expect(ed.saveState.value).toBe('saved')
    ed.rename('Z2')
    await vi.advanceTimersByTimeAsync(800)
    expect(api.saves.at(-1)!.expectedHash).toBe('keep-1')
    expect(ed.saveState.value).toBe('saved')
  })

  it('beforeunload : keepalive en vol + debounce écoulé → pas de seconde sauvegarde du même job', async () => {
    const { api, ed } = await opened()
    const calls: { h: string | null; keepalive: boolean }[] = []
    let fail!: () => void
    api.save = (_s: string, d: MapDocument, h: string | null, o?: any) => {
      calls.push({ h, keepalive: !!o?.keepalive })
      if (o?.keepalive) return new Promise((_, reject) => (fail = () => reject(new Error('net'))))
      return Promise.resolve({ hash: 'n', doc: d })
    }
    ed.rename('Z')
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    await vi.advanceTimersByTimeAsync(800)
    expect(calls).toEqual([{ h: 'h-a-0', keepalive: true }])
    // échec du keepalive : la sauvegarde normale est reprogrammée
    fail()
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(800)
    expect(calls).toHaveLength(2)
    expect(calls[1].keepalive).toBe(false)
    expect(ed.saveState.value).toBe('saved')
  })

  it('beforeunload : keepalive réussi + debounce écoulé → une seule sauvegarde, état saved, empreinte à jour', async () => {
    const { api, ed } = await opened()
    const calls: (string | null)[] = []
    api.save = async (_s: string, d: MapDocument, h: string | null) => {
      calls.push(h)
      return { hash: 'keep-1', doc: d }
    }
    ed.rename('Z')
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    await vi.advanceTimersByTimeAsync(800)
    expect(calls).toEqual(['h-a-0'])
    expect(ed.saveState.value).toBe('saved')
    ed.rename('Z2')
    await vi.advanceTimersByTimeAsync(800)
    expect(calls).toEqual(['h-a-0', 'keep-1'])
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

  it('open pendant un conflit lève UnsavedChangesError ; discard abandonne', async () => {
    const { api, ed } = await opened()
    api.failWith = new ApiError(409, { error: 'conflict', hash: 'z' })
    ed.rename('Local')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveState.value).toBe('conflict')
    await expect(ed.open('b')).rejects.toBeInstanceOf(UnsavedChangesError)
    expect(ed.slug.value).toBe('a')
    expect(ed.doc.value!.title).toBe('Local')
    await ed.open('b', { discard: true })
    expect(ed.slug.value).toBe('b')
    expect(ed.saveState.value).toBe('saved')
  })

  it('open pendant une erreur non enregistrée lève UnsavedChangesError', async () => {
    const { api, ed } = await opened()
    api.failWith = new ApiError(400, { error: 'invalid', message: 'Carte invalide' })
    ed.rename('X')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveState.value).toBe('error')
    await expect(ed.open('b')).rejects.toBeInstanceOf(UnsavedChangesError)
  })

  it('réouverture avec un hash différent vide l’historique', async () => {
    const { api, ed } = await opened('a')
    ed.rename('A2')
    await ed.open('b')
    api.hashes.set('a', 'externe')
    api.docs.set('a', newMapDocument('Externe'))
    await ed.open('a')
    expect(ed.doc.value!.title).toBe('Externe')
    expect(ed.canUndo.value).toBe(false)
  })

  it('modification pendant open() : enregistrée vers la bonne carte', async () => {
    const { api, ed } = await opened('a')
    const get = api.get.bind(api)
    api.get = async (s: string) => {
      ed.rename('Pendant')
      return get(s)
    }
    await ed.open('b')
    expect(api.saves.map((x) => [x.slug, x.doc.title])).toEqual([['a', 'Pendant']])
    expect(ed.doc.value!.title).toBe('B')
  })

  it('beforeunload : preventDefault si non enregistré, keepalive sous conditions', async () => {
    const { api, ed } = await opened()
    const saved: any[] = []
    api.save = async (s: string, d: MapDocument, h: string | null, o?: any) => {
      saved.push({ s, h, o })
      return { hash: 'x', doc: d }
    }
    const fire = () => {
      const event = new Event('beforeunload', { cancelable: true }) as any
      window.dispatchEvent(event)
      return event as BeforeUnloadEvent
    }
    expect(fire().defaultPrevented).toBe(false)
    ed.rename('Z')
    expect(fire().defaultPrevented).toBe(true)
    expect(saved).toEqual([{ s: 'a', h: 'h-a-0', o: { keepalive: true } }])
    // trop gros : pas de keepalive
    saved.length = 0
    ed.rename('y'.repeat(70000))
    expect(fire().defaultPrevented).toBe(true)
    expect(saved).toHaveLength(0)
  })

  it('backoff 2 s, 4 s, 8 s sur erreur réseau et 5xx, plafonné ; nouvelle édition = nouvel essai', async () => {
    const { api, ed } = await opened()
    api.failWith = new ApiError(503, {})
    ed.rename('R')
    await vi.advanceTimersByTimeAsync(800)
    expect(api.saves).toHaveLength(1)
    expect(ed.saveState.value).toBe('error')
    expect(ed.saveError.value).toBeTruthy()
    await vi.advanceTimersByTimeAsync(1999)
    expect(api.saves).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(api.saves).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(3999)
    expect(api.saves).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(api.saves).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(8000)
    expect(api.saves).toHaveLength(4)
    api.failWith = null
    await vi.advanceTimersByTimeAsync(16000)
    expect(api.saves).toHaveLength(5)
    expect(ed.saveState.value).toBe('saved')
    expect(ed.saveError.value).toBeNull()
  })

  it('pas de nouvel essai automatique sur 400/404 ; une édition relance', async () => {
    const { api, ed } = await opened()
    api.failWith = new ApiError(400, { error: 'invalid', message: 'Carte invalide' })
    ed.rename('R')
    await vi.advanceTimersByTimeAsync(800)
    expect(ed.saveState.value).toBe('error')
    expect(ed.saveError.value).toBe('Carte invalide')
    await vi.advanceTimersByTimeAsync(120000)
    expect(api.saves).toHaveLength(1)
    api.failWith = null
    ed.rename('R2')
    await vi.advanceTimersByTimeAsync(800)
    expect(api.saves).toHaveLength(2)
    expect(ed.saveState.value).toBe('saved')
  })

  it('remove sur le nœud en cours de création ne laisse rien dans l’historique', async () => {
    const { ed } = await opened()
    ed.addChild()
    const id = ed.editingId.value!
    ed.remove()
    expect(findNode(ed.doc.value!.root, id)).toBeNull()
    expect(ed.editingId.value).toBeNull()
    expect(ed.canUndo.value).toBe(false)
  })

  it('éditer la racine remplace le titre par défaut (une seule étape d’annulation)', async () => {
    const api = fakeApi()
    api.docs.set('a', newMapDocument('Nouvelle carte'))
    const ed = useEditor(api, widthOf)
    await ed.open('a')
    ed.startEdit(ed.doc.value!.root.id)
    ed.commitEdit('Projet')
    expect(ed.doc.value!.title).toBe('Projet')
    expect(ed.doc.value!.root.text).toBe('Projet')
    ed.undo()
    expect(ed.doc.value!.title).toBe('Nouvelle carte')
    expect(ed.doc.value!.root.text).toBe('Nouvelle carte')
  })

  it('après un renommage explicite, le titre et la racine sont indépendants', async () => {
    const api = fakeApi()
    api.docs.set('a', newMapDocument('Nouvelle carte'))
    const ed = useEditor(api, widthOf)
    await ed.open('a')
    ed.rename('Voyage')
    ed.startEdit(ed.doc.value!.root.id)
    ed.commitEdit('Autre')
    expect(ed.doc.value!.title).toBe('Voyage')
    expect(ed.doc.value!.root.text).toBe('Autre')
  })
})
