import { defineModule } from '@/contracts'
import { toggleProjects } from './ProjectsPanel'
import { storage } from './service'

export default defineModule({
  name: 'storage',
  setup({ provide, registries }) {
    provide('storage', storage)
    registries.actions.add({
      id: 'storage.projects',
      order: 5,
      label: 'storage:projects',
      bar: 'top',
      run: toggleProjects,
    })
  },
})
