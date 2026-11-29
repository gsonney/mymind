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
export function isLocalHost(host: string | undefined, port: string = listeningPort()): boolean {
  const value = (host ?? '').toLowerCase()
  return value === `127.0.0.1:${port}` || value === `localhost:${port}`
}

/** Vrai si l'en-tête Origin désigne l'application locale (`null` et les autres origines sont refusés). */
export function isLocalOrigin(origin: string, port: string = listeningPort()): boolean {
  const value = origin.toLowerCase()
  return value === `http://127.0.0.1:${port}` || value === `http://localhost:${port}`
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
        if (!isLocalOrigin(origin)) return response.forbidden({ error: 'forbidden' })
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
