import { test } from '@japa/runner'
import env from '#start/env'
import type { HttpContext } from '@adonisjs/core/http'
import { LocalHostMiddleware, isLocalHost, isLocalOrigin } from '#middleware/local_api_middleware'

function fakeContext(host?: string) {
  const forbidden: unknown[] = []
  const ctx = {
    request: { header: (name: string) => (name === 'host' ? host : undefined) },
    response: {
      forbidden: (body: unknown) => {
        forbidden.push(body)
        return 'forbidden-response'
      },
    },
  } as unknown as HttpContext
  return { ctx, forbidden }
}

test.group('LocalHostMiddleware', () => {
  test('Host étranger : forbidden, next non appelé', async ({ assert }) => {
    const { ctx, forbidden } = fakeContext('evil.example')
    let called = false
    const result = await new LocalHostMiddleware().handle(ctx, async () => {
      called = true
    })
    assert.equal(result, 'forbidden-response')
    assert.deepEqual(forbidden, [{ error: 'forbidden' }])
    assert.isFalse(called)
  })

  test('Host absent : forbidden', async ({ assert }) => {
    const { ctx } = fakeContext(undefined)
    let called = false
    await new LocalHostMiddleware().handle(ctx, async () => {
      called = true
    })
    assert.isFalse(called)
  })

  test('bon Host : next appelé', async ({ assert }) => {
    const port = String(env.get('PORT'))
    const { ctx, forbidden } = fakeContext(`127.0.0.1:${port}`)
    let called = false
    await new LocalHostMiddleware().handle(ctx, async () => {
      called = true
    })
    assert.isTrue(called)
    assert.lengthOf(forbidden, 0)
  })
})

test.group('isLocalHost / isLocalOrigin', () => {
  test('isLocalHost', ({ assert }) => {
    assert.isTrue(isLocalHost('127.0.0.1:3333', '3333'))
    assert.isTrue(isLocalHost('localhost:3333', '3333'))
    assert.isTrue(isLocalHost('LocalHost:3333', '3333'))
    assert.isFalse(isLocalHost('127.0.0.1:4444', '3333'))
    assert.isFalse(isLocalHost('127.0.0.1', '3333'))
    assert.isFalse(isLocalHost('evil.example', '3333'))
    assert.isFalse(isLocalHost(undefined, '3333'))
  })

  test('isLocalOrigin : null refusé, casse mixte acceptée', ({ assert }) => {
    assert.isTrue(isLocalOrigin('http://127.0.0.1:3333', '3333'))
    assert.isTrue(isLocalOrigin('HTTP://LocalHost:3333', '3333'))
    assert.isFalse(isLocalOrigin('null', '3333'))
    assert.isFalse(isLocalOrigin('https://localhost:3333', '3333'))
    assert.isFalse(isLocalOrigin('http://localhost:4444', '3333'))
    assert.isFalse(isLocalOrigin('https://evil.example', '3333'))
  })
})
