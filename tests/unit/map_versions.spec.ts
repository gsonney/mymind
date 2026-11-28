import { test } from '@japa/runner'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { newMapDocument, serializeMapDocument } from '#shared/map_document'
import { MapVersions } from '../../app/maps/map_versions.js'

const run = promisify(execFile)

async function tempDir(cleanup: (fn: () => Promise<void>) => void, repo: boolean) {
  const dir = await mkdtemp(join(tmpdir(), 'mymind-versions-'))
  cleanup(() => rm(dir, { recursive: true, force: true }))
  if (repo) {
    await run('git', ['init', '-q'], { cwd: dir })
    await run('git', ['config', 'user.name', 'Test'], { cwd: dir })
    await run('git', ['config', 'user.email', 'test@example.com'], { cwd: dir })
  }
  return dir
}

async function writeMap(dir: string, title: string) {
  await writeFile(join(dir, 'carte.json'), serializeMapDocument(newMapDocument(title)))
}

test.group('MapVersions', () => {
  test('isRepo est faux hors dépôt', async ({ assert }, ) => {
    assert.isFalse(await new MapVersions('/nonexistent-mymind-dir').isRepo())
  })

  test('isRepo est faux hors dépôt (dossier existant)', async ({ assert, cleanup }) => {
    const dir = await tempDir(cleanup, false)
    assert.isFalse(await new MapVersions(dir).isRepo())
  })

  test('commits, list, show', async ({ assert, cleanup }) => {
    const dir = await tempDir(cleanup, true)
    const versions = new MapVersions(dir)
    assert.isTrue(await versions.isRepo())
    assert.isFalse(await versions.isTracked('carte'))
    assert.deepEqual(await versions.list('carte'), [])

    await writeMap(dir, 'Un')
    const first = await versions.commit('carte', 'Première')
    assert.equal(first.status, 'committed')
    assert.isTrue(await versions.isTracked('carte'))
    assert.deepEqual(await versions.commit('carte', 'Rien'), { status: 'unchanged' })

    await writeMap(dir, 'Deux')
    const second = await versions.commit('carte', 'Seconde')
    assert.equal(second.status, 'committed')

    const list = await versions.list('carte')
    assert.deepEqual(
      list.map((v) => v.message),
      ['Seconde', 'Première']
    )
    assert.match(list[0].date, /^\d{4}-\d{2}-\d{2}T/)
    const sha = (first as { sha: string }).sha
    assert.equal((await versions.show('carte', sha)).title, 'Un')
    assert.equal((await versions.show('carte', sha.slice(0, 7))).title, 'Un')
  })

  test('le commit n’inclut pas les autres fichiers indexés', async ({ assert, cleanup }) => {
    const dir = await tempDir(cleanup, true)
    await writeFile(join(dir, 'init.txt'), 'x')
    await run('git', ['add', 'init.txt'], { cwd: dir })
    await run('git', ['commit', '-q', '-m', 'init'], { cwd: dir })
    await writeFile(join(dir, 'autre.txt'), 'y')
    await run('git', ['add', 'autre.txt'], { cwd: dir })
    await writeMap(dir, 'Un')
    await new MapVersions(dir).commit('carte', 'Carte seule')
    const { stdout: files } = await run('git', ['show', '--name-only', '--format=', 'HEAD'], {
      cwd: dir,
    })
    assert.equal(files.trim(), 'carte.json')
    const { stdout: staged } = await run('git', ['diff', '--cached', '--name-only'], { cwd: dir })
    assert.equal(staged.trim(), 'autre.txt')
  })

  test('refuse un sha dangereux, un message vide, un slug invalide', async ({
    assert,
    cleanup,
  }) => {
    const dir = await tempDir(cleanup, true)
    await writeMap(dir, 'Un')
    const versions = new MapVersions(dir)
    await assert.rejects(() => versions.show('carte', '; rm -rf'))
    await assert.rejects(() => versions.show('carte', 'abcdef0'))
    await assert.rejects(() => versions.commit('carte', '  '))
    await assert.rejects(() => versions.commit('../x', 'm'))
  })

  test('dossier des cartes en sous-dossier d’un dépôt', async ({ assert, cleanup }) => {
    const root = await tempDir(cleanup, true)
    const dir = join(root, 'maps')
    await mkdir(dir)
    await writeFile(join(root, 'autre.txt'), 'y')
    await run('git', ['add', 'autre.txt'], { cwd: root })
    await writeMap(dir, 'Un')
    const versions = new MapVersions(dir)
    assert.isTrue(await versions.isRepo())
    const first = await versions.commit('carte', 'Première')
    assert.equal(first.status, 'committed')
    assert.deepEqual(await versions.commit('carte', 'Rien'), { status: 'unchanged' })
    await writeMap(dir, 'Deux')
    await versions.commit('carte', 'Seconde')
    assert.deepEqual(
      (await versions.list('carte')).map((v) => v.message),
      ['Seconde', 'Première']
    )
    assert.equal((await versions.show('carte', (first as { sha: string }).sha)).title, 'Un')
    const { stdout: files } = await run('git', ['show', '--name-only', '--format=', 'HEAD~1'], {
      cwd: root,
    })
    assert.equal(files.trim(), 'maps/carte.json')
    const { stdout: staged } = await run('git', ['diff', '--cached', '--name-only'], { cwd: root })
    assert.equal(staged.trim(), 'autre.txt')
  })
})
