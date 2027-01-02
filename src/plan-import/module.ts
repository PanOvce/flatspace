import { defineModule } from '@/contracts'
import { AdjustLayer } from './AdjustLayer'
import { PicturePanel } from './PicturePanel'
import { planImport } from './service'

export default defineModule({
  name: 'plan-import',
  setup({ provide, registries: { panels, planLayers } }) {
    provide('planImport', planImport)
    panels.add({
      id: 'plan-import.picture',
      order: 25,
      label: 'plan-import:title',
      visible: ({ mode, selection }) => mode === 'plan' && !selection.length,
      Panel: PicturePanel,
    })
    planLayers.add({ id: 'plan-import.adjust', order: 90, Layer: AdjustLayer })
  },
})
