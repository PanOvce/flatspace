import { defineModule } from '@/contracts'
import { Builder } from './Builder'
import { FitNotice, FitPanel, selectedMisfit } from './Fit'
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
      id: 'kitchen-builder.panel',
      order: 5,
      place: 'furnish',
      shelf: 'kitchen',
      label: 'kitchen-builder:title',
      Panel: Builder,
    })
  },
})
