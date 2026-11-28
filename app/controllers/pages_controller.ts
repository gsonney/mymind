import type { HttpContext } from '@adonisjs/core/http'
import { MapStore } from '../maps/map_store.js'
import { mapsDir } from '../maps/maps_dir.js'

export default class PagesController {
  /** Coquille de l'application : liste des cartes + carte demandée par l'URL. */
  async show({ inertia, params }: HttpContext) {
    const maps = await new MapStore(mapsDir()).list()
    const initialSlug: string | null = typeof params.slug === 'string' ? params.slug : null
    return inertia.render('editor', { maps, initialSlug })
  }
}
