import { test } from '@japa/runner'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import server from '@adonisjs/core/services/server'
import env from '#start/env'

async function page(path: string) {
  const address = server.getNodeServer()!.address() as AddressInfo
  const res = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    headers: { accept: 'text/html' },
  })
  const html = await res.text()
  const match = html.match(/<script[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>/)
  const raw = match ? match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&') : 'null'
  return { status: res.status, body: JSON.parse(raw) as any }
}

test.group('Pages', (group) => {
  group.each.setup(async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mymind-pages-'))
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

  test('GET / rend la page editor avec la liste des cartes', async ({ assert }) => {
    const { status, body } = await page('/')
    assert.equal(status, 200)
    assert.equal(body.component, 'editor')
    assert.deepEqual(body.props.maps, [])
    assert.isNull(body.props.initialSlug)
  })

  test('GET / liste les cartes existantes', async ({ assert }) => {
    const address = server.getNodeServer()!.address() as AddressInfo
    const created = await fetch(`http://127.0.0.1:${address.port}/api/maps`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Voyage' }),
    })
    assert.equal(created.status, 201)
    const { body } = await page('/maps/voyage')
    assert.equal(body.props.initialSlug, 'voyage')
    assert.lengthOf(body.props.maps, 1)
    assert.equal(body.props.maps[0].slug, 'voyage')
    assert.equal(body.props.maps[0].title, 'Voyage')
  })

  test('GET /maps/inconnue transmet le slug demandé', async ({ assert }) => {
    const { status, body } = await page('/maps/inconnue')
    assert.equal(status, 200)
    assert.equal(body.component, 'editor')
    assert.equal(body.props.initialSlug, 'inconnue')
  })

  test('Host étranger : 403 sur / et /maps/:slug, 200 avec le bon Host', async ({ assert }) => {
    const address = server.getNodeServer()!.address() as AddressInfo
    const http = await import('node:http')
    const get = (path: string, host: string) =>
      new Promise<number>((resolve, reject) => {
        const req = http.request(
          { host: '127.0.0.1', port: address.port, path, headers: { host } },
          (res) => {
            res.resume()
            resolve(res.statusCode ?? 0)
          }
        )
        req.on('error', reject)
        req.end()
      })
    assert.equal(await get('/', 'evil.example'), 403)
    assert.equal(await get('/maps/x', 'evil.example'), 403)
    assert.equal(await get('/', `127.0.0.1:${address.port}`), 200)
    assert.equal(await get('/maps/x', `localhost:${address.port}`), 200)
  })
})
