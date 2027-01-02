import { defineModule } from '@/contracts'
import { Plan } from './Plan'
import { Feedback, Rotation, rotate } from './rotate'
import { Scene } from './Scene'

export default defineModule({
  name: 'features/item-placement',
  setup({ registries }) {
    registries.planLayers.add({ id: 'item-placement.plan', order: 60, Layer: Plan })
    registries.sceneLayers.add({ id: 'item-placement.scene', Layer: Scene })
    registries.panels.add({
      id: 'item-placement.turn',
      order: 14,
      place: 'selection',
      label: 'item-placement:panel',
      visible: ({ selection }) => selection.length === 1 && selection[0]?.kind === 'item',
      Panel: Rotation,
    })
    registries.overlays.add({ id: 'item-placement.feedback', Overlay: Feedback })
    registries.actions.add({
      id: 'item-placement.rotate',
      label: 'item-placement:rotate',
      shortcut: 'r',
      run: () => rotate(-15),
    })
  },
})
