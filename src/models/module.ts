import { defineModule } from '@/contracts'
import { Models } from './Models'
import { models } from './service'

export default defineModule({
  name: 'models',
  setup({ provide, registries }) {
    provide('models', models)
    registries.panels.add({ id: 'models.library', order: 25, label: 'models:title', Panel: Models })
  },
})
