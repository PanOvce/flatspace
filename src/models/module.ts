import { defineModule } from '@/contracts'
import { Models } from './Models'
import { forgetUnused, models } from './service'

export default defineModule({
  name: 'models',
  setup({ provide, registries }) {
    provide('models', models)
    forgetUnused()
    registries.panels.add({
      id: 'models.library',
      order: 25,
      place: 'furnish',
      shelf: 'models',
      label: 'models:title',
      Panel: Models,
    })
  },
})
