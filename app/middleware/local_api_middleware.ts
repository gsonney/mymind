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

/** Vrai si le Host désigne l'application locale (127.0.0.1 ou localhost sur le port d'écoute). */
export function isLocalHost(host: string | undefined): boolean {
  const port = listeningPort()
  const value = (host ?? '').toLowerCase()
  return value === `127.0.0.1:${port}` || value === `localhost:${port}`
}

/** Protège les pages : refuse les Host étrangers (DNS rebinding). */
export class LocalHostMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    if (!isLocalHost(request.header('host'))) return response.forbidden({ error: 'forbidden' })
    return next()
  }
}

/**
 * Protège l'API locale : Host local, refus des mutations inter-sites (Sec-Fetch-Site / Origin)
 * et JSON exigé pour toute requête d'écriture avec corps (formulaires inter-sites).
 */
export default class LocalApiMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    if (!isLocalHost(request.header('host'))) return response.forbidden({ error: 'forbidden' })
    if (WRITE_METHODS.has(request.method())) {
      const site = request.header('sec-fetch-site')
      if (site !== undefined && site !== 'same-origin' && site !== 'none') {
        return response.forbidden({ error: 'forbidden' })
      }
      const origin = request.header('origin')
      if (origin !== undefined) {
        const port = listeningPort()
        const o = origin.toLowerCase()
        if (o !== `http://127.0.0.1:${port}` && o !== `http://localhost:${port}`) {
          return response.forbidden({ error: 'forbidden' })
        }
      }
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
