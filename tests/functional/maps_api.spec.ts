import { test } from '@japa/runner'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import server from '@adonisjs/core/services/server'
import env from '#start/env'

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

test.group('API /api/maps', (group) => {
  group.each.setup(async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mymind-api-'))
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

  test('cycle complet', async ({ assert }) => {
    const created = await call('POST', '/api/maps', { title: 'Voyage' })
    assert.equal(created.status, 201)
    assert.equal(created.body.slug, 'voyage')

    const got = await call('GET', '/api/maps/voyage')
    assert.equal(got.status, 200)
    assert.equal(got.body.hash, created.body.hash)

    const doc = { ...got.body.doc, title: 'Voyage 2' }
    const put = await call('PUT', '/api/maps/voyage', { doc, expectedHash: got.body.hash })
    assert.equal(put.status, 200)
    assert.equal(put.body.doc.title, 'Voyage 2')

    const list = await call('GET', '/api/maps')
    assert.deepEqual(
      list.body.map((m: any) => m.title),
      ['Voyage 2']
    )

    const dup = await call('POST', '/api/maps/voyage/duplicate')
    assert.equal(dup.status, 201)
    assert.equal(dup.body.doc.title, 'Voyage 2 (copie)')

    const removed = await call('DELETE', '/api/maps/voyage')
    assert.equal(removed.status, 204)
    const gone = await call('GET', '/api/maps/voyage')
    assert.equal(gone.status, 404)
    assert.deepEqual(gone.body, { error: 'not_found' })
  })

  test('import', async ({ assert }) => {
    const created = await call('POST', '/api/maps', { title: 'Source' })
    const imported = await call('POST', '/api/maps/import', { doc: created.body.doc })
    assert.equal(imported.status, 201)
    assert.equal(imported.body.slug, 'source-2')
    const bad = await call('POST', '/api/maps/import', { doc: { format: 2 } })
    assert.equal(bad.status, 400)
    assert.equal(bad.body.error, 'invalid')
  })

  test('PUT avec une mauvaise empreinte renvoie 409', async ({ assert }) => {
    const created = await call('POST', '/api/maps', { title: 'Conflit' })
    const put = await call('PUT', '/api/maps/conflit', {
      doc: created.body.doc,
      expectedHash: 'mauvaise',
    })
    assert.equal(put.status, 409)
    assert.equal(put.body.error, 'conflict')
    assert.equal(put.body.hash, created.body.hash)
  })

  test('slug invalide renvoie 400', async ({ assert }) => {
    const res = await call('GET', '/api/maps/..%2Fetc')
    assert.equal(res.status, 400)
    assert.equal(res.body.error, 'invalid')
  })

  test('PUT réécrit updatedAt côté serveur', async ({ assert }) => {
    const created = await call('POST', '/api/maps', { title: 'Horloge' })
    const old = '2000-01-01T00:00:00.000Z'
    const put = await call('PUT', '/api/maps/horloge', {
      doc: { ...created.body.doc, updatedAt: old },
      expectedHash: created.body.hash,
    })
    assert.equal(put.status, 200)
    assert.isAbove(Date.parse(put.body.doc.updatedAt), Date.parse(old))
  })
})

test.group('API /api/maps — sécurité locale', (group) => {
  group.each.setup(async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mymind-sec-'))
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

  test('Host étranger : 403', async ({ assert }) => {
    const address = server.getNodeServer()!.address() as AddressInfo
    // fetch interdit de forcer Host : requête HTTP brute
    const http = await import('node:http')
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port: address.port,
          path: '/api/maps',
          headers: { host: 'evil.example' },
        },
        (res) => {
          res.resume()
          resolve(res.statusCode ?? 0)
        }
      )
      req.on('error', reject)
      req.end()
    })
    assert.equal(status, 403)
  })

  test('mutation inter-sites : 403 (Sec-Fetch-Site / Origin), same-origin accepté', async ({
    assert,
  }) => {
    await call('POST', '/api/maps', { title: 'Voyage' })
    const dup = async (headers: Record<string, string>) => {
      const res = await fetch(`${baseUrl()}/api/maps/voyage/duplicate`, { method: 'POST', headers })
      return res.status
    }
    const cross = await fetch(`${baseUrl()}/api/maps/voyage/duplicate`, {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    })
    assert.equal(cross.status, 403)
    assert.deepEqual(await cross.json(), { error: 'forbidden' })
    assert.equal(await dup({ 'sec-fetch-site': 'same-site' }), 403)
    assert.equal(await dup({ origin: 'https://evil.example' }), 403)
    const list = await call('GET', '/api/maps')
    assert.lengthOf(list.body, 1)
    assert.equal(await dup({ 'sec-fetch-site': 'same-origin', 'origin': baseUrl() }), 201)
    assert.equal(await dup({ 'sec-fetch-site': 'none' }), 201)
  })

  test('POST en formulaire : 415', async ({ assert }) => {
    const res = await fetch(`${baseUrl()}/api/maps`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'title=Piratage',
    })
    assert.equal(res.status, 415)
    const list = await call('GET', '/api/maps')
    assert.lengthOf(list.body, 0)
  })

  test('POST JSON normal : 201', async ({ assert }) => {
    const res = await call('POST', '/api/maps', { title: 'Légitime' })
    assert.equal(res.status, 201)
  })
})
