import { defineModule } from '@/contracts'
import { Lights } from './Lights'

export default defineModule({
  name: 'lighting',
  setup: ({ registries }) =>
    void registries.sceneLayers.add({ id: 'lighting.lights', Layer: Lights }),
})
