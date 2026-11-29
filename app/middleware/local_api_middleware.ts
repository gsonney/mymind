import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import server from '@adonisjs/core/services/server'
import env from '#start/env'
import type { AddressInfo } from 'node:net'

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function listeningPort(): string {
  const address = server.getNodeServer()?.address() as AddressInfo | string | null | undefined
  if (address && typeof address === 'object') return String(address.port)
  return String(env.get('PORT'))
}

/**
 * Protège l'API locale : refuse les Host étrangers (DNS rebinding) et exige du JSON
 * pour toute requête d'écriture avec corps (formulaires inter-sites).
 */
export default class LocalApiMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    const host = (request.header('host') ?? '').toLowerCase()
    const port = listeningPort()
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      return response.forbidden({ error: 'forbidden' })
    }
    if (WRITE_METHODS.has(request.method())) {
      const length = request.header('content-length')
      const hasBody =
        (length !== undefined && length !== '0') || !!request.header('transfer-encoding')
      if (hasBody) {
        const type = (request.header('content-type') ?? '').split(';')[0].trim().toLowerCase()
        if (type !== 'application/json') {
          return response.status(415).send({ error: 'unsupported_media_type' })
        }
      }
    }
    return next()
  }
}
