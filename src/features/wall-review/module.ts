import { defineModule } from '@/contracts'
import { activeLevel } from '@/core'
import { ReviewLayer, ReviewPanel } from './Review'

export default defineModule({
  name: 'features/wall-review',
  setup({ registries: { panels, planLayers } }) {
    panels.add({
      id: 'wall-review.panel',
      order: 26,
      place: 'build',
      label: 'wall-review:title',
      visible: ({ mode }, project) => mode === 'plan' && !!activeLevel(project).underlay,
      Panel: ReviewPanel,
    })
    planLayers.add({ id: 'wall-review.overlay', order: 80, Layer: ReviewLayer })
  },
})
