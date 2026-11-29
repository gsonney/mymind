import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'home': { paramsTuple?: []; params?: {} }
    'pages.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'maps.index': { paramsTuple?: []; params?: {} }
    'maps.store': { paramsTuple?: []; params?: {} }
    'maps.import': { paramsTuple?: []; params?: {} }
    'maps.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'maps.update': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'maps.destroy': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'maps.duplicate': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'map_versions.index': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'map_versions.show': { paramsTuple: [ParamValue,ParamValue]; params: {'slug': ParamValue,'sha': ParamValue} }
    'map_versions.store': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
  }
  GET: {
    'home': { paramsTuple?: []; params?: {} }
    'pages.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'maps.index': { paramsTuple?: []; params?: {} }
    'maps.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'map_versions.index': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'map_versions.show': { paramsTuple: [ParamValue,ParamValue]; params: {'slug': ParamValue,'sha': ParamValue} }
  }
  HEAD: {
    'home': { paramsTuple?: []; params?: {} }
    'pages.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'maps.index': { paramsTuple?: []; params?: {} }
    'maps.show': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'map_versions.index': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'map_versions.show': { paramsTuple: [ParamValue,ParamValue]; params: {'slug': ParamValue,'sha': ParamValue} }
  }
  POST: {
    'maps.store': { paramsTuple?: []; params?: {} }
    'maps.import': { paramsTuple?: []; params?: {} }
    'maps.duplicate': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
    'map_versions.store': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
  }
  PUT: {
    'maps.update': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
  }
  DELETE: {
    'maps.destroy': { paramsTuple: [ParamValue]; params: {'slug': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}