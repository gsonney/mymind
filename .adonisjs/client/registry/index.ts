/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'home': {
    methods: ["GET","HEAD"],
    pattern: '/',
    tokens: [[0,"/"]],
    types: placeholder as Registry['home']['types'],
  },
  'pages.show': {
    methods: ["GET","HEAD"],
    pattern: '/maps/:slug',
    tokens: [[0,"maps"],[1,"slug"]],
    types: placeholder as Registry['pages.show']['types'],
  },
  'maps.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/maps',
    tokens: [[0,"api"],[0,"maps"]],
    types: placeholder as Registry['maps.index']['types'],
  },
  'maps.store': {
    methods: ["POST"],
    pattern: '/api/maps',
    tokens: [[0,"api"],[0,"maps"]],
    types: placeholder as Registry['maps.store']['types'],
  },
  'maps.import': {
    methods: ["POST"],
    pattern: '/api/maps/import',
    tokens: [[0,"api"],[0,"maps"],[0,"import"]],
    types: placeholder as Registry['maps.import']['types'],
  },
  'maps.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/maps/:slug',
    tokens: [[0,"api"],[0,"maps"],[1,"slug"]],
    types: placeholder as Registry['maps.show']['types'],
  },
  'maps.update': {
    methods: ["PUT"],
    pattern: '/api/maps/:slug',
    tokens: [[0,"api"],[0,"maps"],[1,"slug"]],
    types: placeholder as Registry['maps.update']['types'],
  },
  'maps.destroy': {
    methods: ["DELETE"],
    pattern: '/api/maps/:slug',
    tokens: [[0,"api"],[0,"maps"],[1,"slug"]],
    types: placeholder as Registry['maps.destroy']['types'],
  },
  'maps.duplicate': {
    methods: ["POST"],
    pattern: '/api/maps/:slug/duplicate',
    tokens: [[0,"api"],[0,"maps"],[1,"slug"],[0,"duplicate"]],
    types: placeholder as Registry['maps.duplicate']['types'],
  },
  'map_versions.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/maps/:slug/versions',
    tokens: [[0,"api"],[0,"maps"],[1,"slug"],[0,"versions"]],
    types: placeholder as Registry['map_versions.index']['types'],
  },
  'map_versions.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/maps/:slug/versions/:sha',
    tokens: [[0,"api"],[0,"maps"],[1,"slug"],[0,"versions"],[1,"sha"]],
    types: placeholder as Registry['map_versions.show']['types'],
  },
  'map_versions.store': {
    methods: ["POST"],
    pattern: '/api/maps/:slug/versions',
    tokens: [[0,"api"],[0,"maps"],[1,"slug"],[0,"versions"]],
    types: placeholder as Registry['map_versions.store']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
