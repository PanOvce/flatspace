import { defineModule } from '@/contracts'
import { addProjects } from './ProjectsPanel'
import { storage } from './service'

export default defineModule({
  name: 'storage',
  setup({ provide }) {
    provide('storage', storage)
    addProjects()
  },
})
