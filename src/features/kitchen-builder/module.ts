import { defineModule } from '@/contracts'
import { activeLevel } from '@/core'
import { Builder, PlanPreview } from './Builder'
import { FitNotice, FitPanel, selectedMisfit } from './Fit'
import { KitchenPanel, selectedKitchen } from './Kitchen'
export default defineModule({
  name: 'features/kitchen-builder',
  setup({ registries }) {
    registries.overlays.add({ id: 'kitchen-builder.fit', Overlay: FitNotice })
    registries.panels.add({
      id: 'kitchen-builder.fit',
      order: 1,
      place: 'selection',
      label: 'kitchen-builder:fit.title',
      Panel: FitPanel,
      visible: ({ selection }, project) => selectedMisfit(selection, project) !== undefined,
    })
    registries.panels.add({
      id: 'kitchen-builder.kitchen',
      order: 2,
      place: 'selection',
      label: 'kitchen-builder:kitchen',
      Panel: KitchenPanel,
      visible: ({ selection }, project) =>
        selectedKitchen(selection, activeLevel(project)) !== undefined,
    })
    registries.planLayers.add({ id: 'kitchen-builder.preview', order: 70, Layer: PlanPreview })
    registries.panels.add({
      id: 'kitchen-builder.panel',
      order: 5,
      place: 'furnish',
      shelf: 'kitchen',
      label: 'kitchen-builder:title',
      Panel: Builder,
    })
  },
})
