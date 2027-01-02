import { defineModule } from '@/contracts'
import { Builder } from './Builder'
export default defineModule({
  name: 'features/kitchen-builder',
  setup({ registries }) {
    registries.panels.add({
      id: 'kitchen-builder.panel',
      order: 34,
      label: 'kitchen-builder:title',
      Panel: Builder,
    })
  },
})
