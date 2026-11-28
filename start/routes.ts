import router from '@adonisjs/core/services/router'

const MapsController = () => import('#controllers/maps_controller')

router.on('/').renderInertia('home', {}).as('home')

router
  .group(() => {
    router.get('/', [MapsController, 'index'])
    router.post('/', [MapsController, 'store'])
    router.post('/import', [MapsController, 'import'])
    router.get('/:slug', [MapsController, 'show'])
    router.put('/:slug', [MapsController, 'update'])
    router.delete('/:slug', [MapsController, 'destroy'])
    router.post('/:slug/duplicate', [MapsController, 'duplicate'])
  })
  .prefix('/api/maps')
