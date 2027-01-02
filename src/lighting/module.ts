import { defineModule } from '@/contracts'
import { LightingLayer } from './LightingLayer'
import { LightPanel, QualityPanel } from './LightPanel'

export default defineModule({
  name: 'lighting',
  setup({ registries }) {
    // Mounted last, so that it finds the finished scene.
    registries.sceneLayers.add({ id: 'lighting.lights', order: 100, Layer: LightingLayer })
    registries.panels.add({
      id: 'lighting.panel',
      order: 70,
      place: 'scene',
      icon: 'sun',
      label: 'lighting:title',
      Panel: LightPanel,
    })
    registries.panels.add({
      id: 'lighting.quality',
      order: 90,
      place: 'scene',
      icon: 'quality',
      label: 'lighting:quality',
      Panel: QualityPanel,
    })
  },
})
