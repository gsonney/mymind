import app from '@adonisjs/core/services/app'
import env from '#start/env'

/** Dossier des cartes (MAPS_DIR, sinon `maps`), résolu depuis la racine de l'application. */
export function mapsDir(): string {
  return app.makePath(env.get('MAPS_DIR') ?? 'maps')
}
