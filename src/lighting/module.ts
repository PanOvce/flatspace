import { defineModule } from '@/contracts'
import { LightingLayer } from './LightingLayer'
import { LightPanel } from './LightPanel'

export default defineModule({
  name: 'lighting',
  setup({ registries }) {
    // Mounted last, so that it finds the finished scene.
    registries.sceneLayers.add({ id: 'lighting.lights', order: 100, Layer: LightingLayer })
    registries.panels.add({
      id: 'lighting.panel',
      order: 70,
      label: 'lighting:title',
      visible: ({ mode }) => mode !== 'plan',
      Panel: LightPanel,
    })
  },
})
