import { test } from '@japa/runner'
import { execFile } from 'node:child_process'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { AddressInfo } from 'node:net'
import server from '@adonisjs/core/services/server'
import env from '#start/env'

const run = promisify(execFile)

function baseUrl(): string {
  const address = server.getNodeServer()!.address() as AddressInfo
  return `http://127.0.0.1:${address.port}`
}

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(baseUrl() + path, {
    method,
    headers: { 'content-type': 'application/json', 'accept': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, body: text === '' ? null : JSON.parse(text) }
}

test.group('API /api/maps/:slug/versions', (group) => {
  let dir = ''

  group.each.setup(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mymind-versions-api-'))
    const previous = env.get('MAPS_DIR')
    env.set('MAPS_DIR', dir)
    return async () => {
      if (previous === undefined) {
        env.set('MAPS_DIR', undefined as unknown as string)
        delete process.env.MAPS_DIR
      } else {
        env.set('MAPS_DIR', previous)
      }
      await rm(dir, { recursive: true, force: true })
    }
  })

  group.teardown(async () => {
    if (env.get('MAPS_DIR') === 'undefined' || process.env.MAPS_DIR === 'undefined') {
      throw new Error('MAPS_DIR a été restauré à la chaîne "undefined"')
    }
  })

  test('cycle avec dépôt', async ({ assert }) => {
    await run('git', ['init', '-q'], { cwd: dir })
    await run('git', ['config', 'user.name', 'Test'], { cwd: dir })
    await run('git', ['config', 'user.email', 'test@example.com'], { cwd: dir })
    const created = await call('POST', '/api/maps', { title: 'Voyage' })

    const before = await call('GET', '/api/maps/voyage/versions')
    assert.deepEqual(before.body, { enabled: true, tracked: false, versions: [] })

    const first = await call('POST', '/api/maps/voyage/versions', { message: 'Début' })
    assert.equal(first.status, 200)
    assert.equal(first.body.status, 'committed')

    const same = await call('POST', '/api/maps/voyage/versions', { message: 'Encore' })
    assert.deepEqual(same.body, { status: 'unchanged' })

    const after = await call('GET', '/api/maps/voyage/versions')
    assert.isTrue(after.body.tracked)
    assert.equal(after.body.versions.length, 1)
    assert.equal(after.body.versions[0].message, 'Début')

    const shown = await call('GET', `/api/maps/voyage/versions/${first.body.sha}`)
    assert.equal(shown.status, 200)
    assert.equal(shown.body.doc.title, created.body.doc.title)

    const badSha = await call('GET', '/api/maps/voyage/versions/zzzz')
    assert.equal(badSha.status, 400)
    const unknownSha = await call('GET', '/api/maps/voyage/versions/abcdef0')
    assert.equal(unknownSha.status, 404)
    const blankMessage = await call('POST', '/api/maps/voyage/versions', { message: ' ' })
    assert.equal(blankMessage.status, 400)
    const unknownMap = await call('POST', '/api/maps/inconnue/versions', { message: 'm' })
    assert.equal(unknownMap.status, 404)
  })

  test('sans dépôt', async ({ assert }) => {
    await call('POST', '/api/maps', { title: 'Voyage' })
    const list = await call('GET', '/api/maps/voyage/versions')
    assert.deepEqual(list.body, { enabled: false, tracked: false, versions: [] })
    const post = await call('POST', '/api/maps/voyage/versions', { message: 'm' })
    assert.equal(post.status, 409)
    assert.deepEqual(post.body, { error: 'no_repo' })
  })

  test('échec de git : 500 git_failed', async ({ assert }) => {
    await run('git', ['init', '-q'], { cwd: dir })
    await run('git', ['config', 'user.name', 'Test'], { cwd: dir })
    await run('git', ['config', 'user.email', 'test@example.com'], { cwd: dir })
    const hook = join(dir, '.git', 'hooks', 'pre-commit')
    await writeFile(hook, '#!/bin/sh\necho "refusé par le hook" >&2\nexit 1\n')
    await chmod(hook, 0o755)
    await call('POST', '/api/maps', { title: 'Voyage' })
    const res = await call('POST', '/api/maps/voyage/versions', { message: 'm' })
    assert.equal(res.status, 500)
    assert.equal(res.body.error, 'git_failed')
    assert.include(res.body.message, 'Échec de la commande git')
    assert.include(res.body.message, 'refusé par le hook')
  })
})
