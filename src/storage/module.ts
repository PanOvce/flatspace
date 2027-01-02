import { defineModule } from '@/contracts'
import { ProjectsPanel } from './ProjectsPanel'
import { storage } from './service'

export default defineModule({
  name: 'storage',
  setup({ provide, registries }) {
    provide('storage', storage)
    registries.panels.add({
      id: 'storage.projects',
      place: 'project',
      label: 'storage:projects',
      Panel: ProjectsPanel,
    })
  },
})
