import { test } from '@japa/runner'
import { execFile } from 'node:child_process'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { newMapDocument, serializeMapDocument } from '#shared/map_document'
import { GitCommandError } from '../../app/maps/errors.js'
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
  test('isRepo est faux hors dépôt', async ({ assert }) => {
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
    const full = await versions.show('carte', sha)
    assert.equal(full.title, 'Un')
    const short = await versions.show('carte', sha.slice(0, 7))
    assert.equal(short.title, 'Un')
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
    const listed = await versions.list('carte')
    assert.deepEqual(
      listed.map((v) => v.message),
      ['Seconde', 'Première']
    )
    const firstShown = await versions.show('carte', (first as { sha: string }).sha)
    assert.equal(firstShown.title, 'Un')
    const { stdout: files } = await run('git', ['show', '--name-only', '--format=', 'HEAD~1'], {
      cwd: root,
    })
    assert.equal(files.trim(), 'maps/carte.json')
    const { stdout: staged } = await run('git', ['diff', '--cached', '--name-only'], { cwd: root })
    assert.equal(staged.trim(), 'autre.txt')
  })

  test('fichier dans HEAD, retiré de l’index et identique : unchanged', async ({
    assert,
    cleanup,
  }) => {
    const dir = await tempDir(cleanup, true)
    await writeMap(dir, 'Un')
    const versions = new MapVersions(dir)
    await versions.commit('carte', 'Première')
    await run('git', ['rm', '--cached', '-q', 'carte.json'], { cwd: dir })
    assert.deepEqual(await versions.commit('carte', 'Rien'), { status: 'unchanged' })
    assert.lengthOf(await versions.list('carte'), 1)
  })

  test('message commençant par un tiret', async ({ assert, cleanup }) => {
    const dir = await tempDir(cleanup, true)
    await writeMap(dir, 'Un')
    const versions = new MapVersions(dir)
    const committed = await versions.commit('carte', '--amend ok')
    assert.equal(committed.status, 'committed')
    const listed = await versions.list('carte')
    assert.equal(listed[0].message, '--amend ok')
  })

  test('échec de git commit (hook) : GitCommandError', async ({ assert, cleanup }) => {
    const dir = await tempDir(cleanup, true)
    const hook = join(dir, '.git', 'hooks', 'pre-commit')
    await writeFile(hook, '#!/bin/sh\necho "refusé par le hook" >&2\nexit 1\n')
    await chmod(hook, 0o755)
    await writeMap(dir, 'Un')
    try {
      await new MapVersions(dir).commit('carte', 'Première')
      assert.fail('une erreur était attendue')
    } catch (error) {
      assert.instanceOf(error, GitCommandError)
      assert.include((error as Error).message, 'refusé par le hook')
    }
  })

  test('cas clés avec un git localisé en français', async ({ assert, cleanup }) => {
    const saved = { LANG: process.env.LANG, LANGUAGE: process.env.LANGUAGE }
    process.env.LANG = 'fr_FR.UTF-8'
    process.env.LANGUAGE = 'fr'
    cleanup(async () => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    })
    const plain = await tempDir(cleanup, false)
    assert.isFalse(await new MapVersions(plain).isRepo())
    const dir = await tempDir(cleanup, true)
    const versions = new MapVersions(dir)
    assert.deepEqual(await versions.list('carte'), [])
    await writeMap(dir, 'Un')
    const firstCommit = await versions.commit('carte', 'Première')
    assert.equal(firstCommit.status, 'committed')
    assert.deepEqual(await versions.commit('carte', 'Rien'), { status: 'unchanged' })
    await run('git', ['rm', '--cached', '-q', 'carte.json'], { cwd: dir })
    assert.deepEqual(await versions.commit('carte', 'Rien'), { status: 'unchanged' })
    assert.lengthOf(await versions.list('carte'), 1)
  })
})

test.group('MapVersions — JSON invalide', () => {
  test('une ancienne version illisible donne une MapValidationError', async ({
    assert,
    cleanup,
  }) => {
    const dir = await tempDir(cleanup, true)
    await writeFile(join(dir, 'carte.json'), '{ pas du json')
    const versions = new MapVersions(dir)
    const commit = await versions.commit('carte', 'Cassée')
    const sha = (commit as { sha: string }).sha
    await assert.rejects(() => versions.show('carte', sha), /illisible/)
    try {
      await versions.show('carte', sha)
    } catch (error) {
      assert.equal((error as Error).name, 'MapValidationError')
    }
  })
})
