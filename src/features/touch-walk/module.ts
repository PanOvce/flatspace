import { defineModule } from '@/contracts'
import { TouchLayer } from './TouchLayer'

export default defineModule({
  name: 'features/touch-walk',
  setup: ({ registries }) =>
    void registries.sceneLayers.add({ id: 'touch-walk.touch', order: 95, Layer: TouchLayer }),
})
