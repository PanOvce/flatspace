import { defineModule } from '@/contracts'
import { AdjustLayer } from './AdjustLayer'
import { dialogs } from './dialogs'
import { PicturePanel } from './PicturePanel'
import { planImport } from './service'

export default defineModule({
  name: 'plan-import',
  setup({ provide, registries: { panels, planLayers, starts } }) {
    provide('planImport', planImport)
    starts.add({
      id: 'plan-import.trace',
      order: 20,
      label: 'plan-import:start.label',
      text: 'plan-import:start.text',
      icon: 'picture',
      run: () => void dialogs.getState().show('import'),
    })
    panels.add({
      id: 'plan-import.picture',
      order: 25,
      place: 'build',
      label: 'plan-import:title',
      visible: ({ mode }) => mode === 'plan',
      Panel: PicturePanel,
    })
    planLayers.add({ id: 'plan-import.adjust', order: 90, Layer: AdjustLayer })
  },
})
