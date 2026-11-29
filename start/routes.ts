import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const PagesController = () => import('#controllers/pages_controller')
const MapsController = () => import('#controllers/maps_controller')
const MapVersionsController = () => import('#controllers/map_versions_controller')

router.get('/', [PagesController, 'show']).as('home').use(middleware.localHost())
router.get('/maps/:slug', [PagesController, 'show']).use(middleware.localHost())

router
  .group(() => {
    router.get('/', [MapsController, 'index'])
    router.post('/', [MapsController, 'store'])
    router.post('/import', [MapsController, 'import'])
    router.get('/:slug', [MapsController, 'show'])
    router.put('/:slug', [MapsController, 'update'])
    router.delete('/:slug', [MapsController, 'destroy'])
    router.post('/:slug/duplicate', [MapsController, 'duplicate'])
    router.get('/:slug/versions', [MapVersionsController, 'index'])
    router.get('/:slug/versions/:sha', [MapVersionsController, 'show'])
    router.post('/:slug/versions', [MapVersionsController, 'store'])
  })
  .prefix('/api/maps')
  .use(middleware.localApi())
