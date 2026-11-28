import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'
import { MapValidationError, type MapDocument } from '#shared/map_document'
import { MapConflictError, MapNotFoundError } from '../maps/errors.js'
import { MapStore } from '../maps/map_store.js'

function store(): MapStore {
  return new MapStore(app.makePath(env.get('MAPS_DIR') ?? 'maps'))
}

function checkSlug(slug: string): void {
  if (!MapStore.isValidSlug(slug)) throw new MapValidationError('Identifiant de carte invalide.')
}

/** Exécute l'action et traduit les erreurs du stockage en réponses JSON. */
async function respond(
  response: HttpContext['response'],
  action: () => Promise<unknown>
): Promise<unknown> {
  try {
    return await action()
  } catch (error) {
    if (error instanceof MapNotFoundError) return response.notFound({ error: 'not_found' })
    if (error instanceof MapConflictError) {
      return response.conflict({ error: 'conflict', hash: error.currentHash })
    }
    if (error instanceof MapValidationError) {
      return response.badRequest({ error: 'invalid', message: error.message })
    }
    throw error
  }
}

export default class MapsController {
  async index({ response }: HttpContext) {
    return respond(response, () => store().list())
  }

  async store({ request, response }: HttpContext) {
    return respond(response, async () => {
      const title = request.input('title')
      if (typeof title !== 'string' || title.trim() === '') {
        throw new MapValidationError('Le titre de la carte est obligatoire.')
      }
      const created = await store().create(title.trim())
      return response.created(created)
    })
  }

  async import({ request, response }: HttpContext) {
    return respond(response, async () => {
      const created = await store().importDoc(request.input('doc') as MapDocument)
      return response.created(created)
    })
  }

  async show({ params, response }: HttpContext) {
    return respond(response, async () => {
      checkSlug(params.slug)
      return store().read(params.slug)
    })
  }

  async update({ params, request, response }: HttpContext) {
    return respond(response, async () => {
      checkSlug(params.slug)
      const expectedHash = request.input('expectedHash')
      if (expectedHash !== null && typeof expectedHash !== 'string') {
        throw new MapValidationError('L’empreinte attendue est invalide.')
      }
      return store().write(params.slug, request.input('doc') as MapDocument, expectedHash)
    })
  }

  async destroy({ params, response }: HttpContext) {
    return respond(response, async () => {
      checkSlug(params.slug)
      await store().remove(params.slug)
      return response.noContent()
    })
  }

  async duplicate({ params, response }: HttpContext) {
    return respond(response, async () => {
      checkSlug(params.slug)
      return response.created(await store().duplicate(params.slug))
    })
  }
}
