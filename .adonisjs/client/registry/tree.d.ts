/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  home: typeof routes['home']
  pages: {
    show: typeof routes['pages.show']
  }
  maps: {
    index: typeof routes['maps.index']
    store: typeof routes['maps.store']
    import: typeof routes['maps.import']
    show: typeof routes['maps.show']
    update: typeof routes['maps.update']
    destroy: typeof routes['maps.destroy']
    duplicate: typeof routes['maps.duplicate']
  }
  mapVersions: {
    index: typeof routes['map_versions.index']
    show: typeof routes['map_versions.show']
    store: typeof routes['map_versions.store']
  }
}
