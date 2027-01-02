import { defineModule } from '@/contracts'
import { activeLevel } from '@/core'
import { Restyling } from './Restyling'

export default defineModule({
  name: 'features/restyling',
  setup({ registries }) {
    registries.panels.add({
      id: 'restyling.finish',
      order: 12,
      place: 'selection',
      label: 'restyling:title',
      visible: ({ selection }, project) => {
        const target = selection[0]
        return (
          selection.length === 1 &&
          !!target &&
          (target.kind !== 'opening' ||
            activeLevel(project).openings[target.id]?.kind !== 'opening')
        )
      },
      Panel: Restyling,
    })
  },
})
