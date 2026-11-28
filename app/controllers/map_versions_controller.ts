import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'
import { MapValidationError } from '#shared/map_document'
import { MapNotFoundError } from '../maps/errors.js'
import { MapVersions } from '../maps/map_versions.js'

function versions(): MapVersions {
  return new MapVersions(app.makePath(env.get('MAPS_DIR') ?? 'maps'))
}

async function respond(
  response: HttpContext['response'],
  action: () => Promise<unknown>
): Promise<unknown> {
  try {
    return await action()
  } catch (error) {
    if (error instanceof MapNotFoundError) return response.notFound({ error: 'not_found' })
    if (error instanceof MapValidationError) {
      return response.badRequest({ error: 'invalid', message: error.message })
    }
    throw error
  }
}

export default class MapVersionsController {
  async index({ params, response }: HttpContext) {
    return respond(response, async () => {
      const v = versions()
      if (!(await v.isRepo())) return { enabled: false, tracked: false, versions: [] }
      return {
        enabled: true,
        tracked: await v.isTracked(params.slug),
        versions: await v.list(params.slug),
      }
    })
  }

  async show({ params, response }: HttpContext) {
    return respond(response, async () => ({ doc: await versions().show(params.slug, params.sha) }))
  }

  async store({ params, request, response }: HttpContext) {
    return respond(response, async () => {
      const v = versions()
      if (!(await v.isRepo())) return response.conflict({ error: 'no_repo' })
      return v.commit(params.slug, request.input('message'))
    })
  }
}
