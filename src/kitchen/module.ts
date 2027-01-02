import { defineModule } from '@/contracts'
import { layout } from './layout'

export default defineModule({
  name: 'kitchen',
  setup({ provide }) {
    provide('kitchen', { layout })
  },
})
