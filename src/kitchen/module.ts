import { defineModule } from '@/contracts'
import { layout } from './layout'
import { Model, SymbolView } from './Model'
import { finishes, type Kind, sizes } from './units'

export default defineModule({
  name: 'kitchen',
  setup({ provide, registries }) {
    provide('kitchen', { layout })
    for (const kind of Object.keys(sizes) as Kind[]) {
      const [x, y, z] = sizes[kind]
      registries.itemTypes.add({
        id: `kitchen.${kind}`,
        label: `kitchen:${kind}`,
        category: 'kitchen',
        mount:
          kind === 'wall'
            ? 'wall'
            : ['worktop', 'sink', 'hob'].includes(kind)
              ? 'surface'
              : 'floor',
        size: { x, y, z },
        solid: true,
        parts: finishes[kind].map((id) => ({ id, label: `kitchen:${id}` })),
        Model,
        Symbol: SymbolView,
      })
    }
  },
})
