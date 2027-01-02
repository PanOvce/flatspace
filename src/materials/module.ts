import { defineModule } from '@/contracts'
import { FinishEditor } from './FinishEditor'
import { definitions } from './library'
import { forPart, forSurface, prepare, withShade } from './three-materials'

export default defineModule({
  name: 'materials',
  setup({ provide, registries }) {
    provide('materials', { forSurface, forPart, withShade, FinishEditor })
    for (const definition of definitions) registries.materials.add(definition)
    prepare(['wallPaint', 'oakBoards', 'oak', 'linen', 'tweed'].map((name) => `materials.${name}`))
  },
})
