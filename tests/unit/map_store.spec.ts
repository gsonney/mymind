import { test } from '@japa/runner'
import { mkdir, mkdtemp, readdir, rm, writeFile, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serializeMapDocument } from '#shared/map_document'
import { MapStore } from '../../app/maps/map_store.js'
import { MapConflictError } from '../../app/maps/errors.js'

async function withStore(
  cleanup: (fn: () => Promise<void>) => void
): Promise<{ store: MapStore; dir: string }> {
  const dir = await mkdtemp(join(tmpdir(), 'mymind-store-'))
  cleanup(() => rm(dir, { recursive: true, force: true }))
  return { store: new MapStore(dir), dir }
}

test.group('MapStore', () => {
  test('slugify retire accents et ponctuation', ({ assert }) => {
    assert.equal(MapStore.slugify('Été à Paris'), 'ete-a-paris')
    assert.equal(MapStore.slugify('!!!'), 'carte')
  })

  test('isValidSlug refuse les chemins', ({ assert }) => {
    assert.isFalse(MapStore.isValidSlug('../x'))
    assert.isTrue(MapStore.isValidSlug('ete-a-paris'))
  })

  test('create dédoublonne les slugs', async ({ assert, cleanup }) => {
    const { store } = await withStore(cleanup)
    const a = await store.create('Été à Paris')
    const b = await store.create('Été à Paris')
    assert.equal(a.slug, 'ete-a-paris')
    assert.equal(b.slug, 'ete-a-paris-2')
  })

  test('read rend le document créé', async ({ assert, cleanup }) => {
    const { store } = await withStore(cleanup)
    const created = await store.create('Projet')
    const read = await store.read(created.slug)
    assert.deepEqual(read.doc, created.doc)
    assert.equal(read.hash, created.hash)
  })

  test('write avec une mauvaise empreinte lève MapConflictError', async ({ assert, cleanup }) => {
    const { store, dir } = await withStore(cleanup)
    const { slug, doc } = await store.create('Projet')
    const onDisk = createHash('sha256')
      .update(await readFile(join(dir, `${slug}.json`)))
      .digest('hex')
    try {
      await store.write(slug, doc, 'mauvaise')
      assert.fail('conflit attendu')
    } catch (error) {
      assert.instanceOf(error, MapConflictError)
      assert.equal((error as MapConflictError).currentHash, onDisk)
    }
  })

  test('write avec null force même si le fichier a changé sur disque', async ({
    assert,
    cleanup,
  }) => {
    const { store, dir } = await withStore(cleanup)
    const { slug, doc, hash } = await store.create('Projet')
    await writeFile(join(dir, `${slug}.json`), serializeMapDocument({ ...doc, title: 'Externe' }))
    try {
      await store.write(slug, doc, hash)
      assert.fail('conflit attendu')
    } catch (error) {
      assert.instanceOf(error, MapConflictError)
    }
    const result = await store.write(slug, { ...doc, title: 'Autre' }, null)
    const reread = await store.read(slug)
    assert.equal(reread.hash, result.hash)
    assert.equal(reread.doc.title, 'Autre')
    const files = await readdir(dir)
    assert.isFalse(files.some((f) => f.endsWith('.tmp')))
  })

  test('write nettoie le .tmp et propage l’erreur si le rename échoue', async ({
    assert,
    cleanup,
  }) => {
    const { store, dir } = await withStore(cleanup)
    const { doc } = await store.create('Projet')
    await mkdir(join(dir, 'cible.json'))
    let failed = false
    try {
      await store.write('cible', doc, null)
    } catch {
      failed = true
    }
    assert.isTrue(failed)
    const files = await readdir(dir)
    assert.isFalse(files.some((f) => f.endsWith('.tmp')))
  })

  test('write avec la bonne empreinte réussit', async ({ assert, cleanup }) => {
    const { store } = await withStore(cleanup)
    const { slug, doc, hash } = await store.create('Projet')
    const result = await store.write(slug, doc, hash)
    assert.match(result.hash, /^[0-9a-f]{64}$/)
  })

  test('list ignore les fichiers invalides', async ({ assert, cleanup }) => {
    const { store, dir } = await withStore(cleanup)
    await store.create('Projet')
    await writeFile(join(dir, 'cassé.json'), '{ pas du json')
    const list = await store.list()
    assert.lengthOf(list, 1)
    assert.equal(list[0].slug, 'projet')
  })

  test('duplicate et remove', async ({ assert, cleanup }) => {
    const { store } = await withStore(cleanup)
    const a = await store.create('Projet')
    const copy = await store.duplicate(a.slug)
    assert.equal(copy.doc.title, 'Projet (copie)')
    await store.remove(copy.slug)
    assert.lengthOf(await store.list(), 1)
  })
})
