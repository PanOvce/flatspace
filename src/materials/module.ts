import { defineModule } from '@/contracts'
import { PAINT } from '@/core'
import { ColorPanel } from './ColorPanel'
import { FinishEditor } from './FinishEditor'
import { forPart, forSurface } from './three-materials'

export default defineModule({
  name: 'materials',
  setup({ provide, registries }) {
    provide('materials', { forSurface, forPart, FinishEditor })
    registries.materials.add({
      id: PAINT,
      label: 'materials:paint',
      category: 'paint',
      color: '#ffffff',
      glossiness: 0.1,
      tileSize: 1000,
    })
    registries.panels.add({
      id: 'materials.color',
      order: 20,
      label: 'materials:title',
      visible: ({ selection }) => selection[0]?.kind === 'item',
      Panel: ColorPanel,
    })
  },
})
