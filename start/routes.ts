import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'

const MapsController = () => import('#controllers/maps_controller')
const MapVersionsController = () => import('#controllers/map_versions_controller')

router.on('/').renderInertia('home', {}).as('home')

// Page de démonstration du rendu de la carte (temporaire, dev uniquement)
if (!app.inProduction) router.on('/dev/canvas').renderInertia('dev_canvas', {})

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
