import { defineModule } from '@/contracts'
import { activeLevel } from '@/core'
import { NextStep } from './NextStep'
import { ReviewLayer, ReviewPanel } from './Review'

export default defineModule({
  name: 'features/wall-review',
  setup({ registries: { panels, planLayers, overlays } }) {
    panels.add({
      id: 'wall-review.panel',
      order: 26,
      place: 'build',
      label: 'wall-review:title',
      visible: ({ mode }, project) => mode === 'plan' && !!activeLevel(project).underlay,
      Panel: ReviewPanel,
    })
    overlays.add({ id: 'wall-review.next-step', Overlay: NextStep })
    planLayers.add({ id: 'wall-review.overlay', order: 80, Layer: ReviewLayer })
  },
})
