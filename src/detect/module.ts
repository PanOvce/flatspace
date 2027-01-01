import { defineModule } from '@/contracts'

/** STAND-IN (package F): never finds a wall. */
export default defineModule({
  name: 'detect',
  setup: ({ provide }) => provide('detect', { detectWalls: async () => [] }),
})
