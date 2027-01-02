import { defineModule } from '@/contracts'
import { ColorPanel } from './ColorPanel'
import { FinishEditor } from './FinishEditor'
import { definitions } from './library'
import { forPart, forSurface } from './three-materials'

export default defineModule({
  name: 'materials',
  setup({ provide, registries }) {
    provide('materials', { forSurface, forPart, FinishEditor })
    for (const definition of definitions) registries.materials.add(definition)
    registries.panels.add({
      id: 'materials.color',
      order: 20,
      label: 'materials:title',
      visible: ({ selection }) => selection[0]?.kind === 'item',
      Panel: ColorPanel,
    })
  },
})
