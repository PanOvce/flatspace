import { defineModule } from '@/contracts'
import { storage } from './service'

export default defineModule({
  name: 'storage',
  setup: ({ provide }) => provide('storage', storage),
})
