import { defineModule } from '@/contracts'
import { FinishEditor } from './FinishEditor'
import { definitions } from './library'
import { forPart, forSurface, prepare } from './three-materials'

export default defineModule({
  name: 'materials',
  setup({ provide, registries }) {
    provide('materials', { forSurface, forPart, FinishEditor })
    for (const definition of definitions) registries.materials.add(definition)
    prepare(['wallPaint', 'oakBoards', 'oak', 'linen', 'canvas'].map((name) => `materials.${name}`))
  },
})
