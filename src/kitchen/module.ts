import { defineModule } from '@/contracts'

/** STAND-IN (package K): an empty kitchen. */
export default defineModule({
  name: 'kitchen',
  setup: ({ provide }) => provide('kitchen', { layout: () => ({ items: [], problems: [] }) }),
})
