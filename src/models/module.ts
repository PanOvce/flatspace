import { defineModule, NotImplementedError } from '@/contracts'

const missing = async () => {
  throw new NotImplementedError('Importing models')
}

/** STAND-IN (package G). */
export default defineModule({
  name: 'models',
  setup: ({ provide }) =>
    provide('models', {
      inspect: missing,
      add: missing,
      list: async () => [],
      remove: missing,
      load: missing,
    }),
})
