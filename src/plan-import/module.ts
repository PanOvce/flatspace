import { defineModule, NotImplementedError } from '@/contracts'

const missing = async () => {
  throw new NotImplementedError('Importing a plan')
}

/** STAND-IN (package E). */
export default defineModule({
  name: 'plan-import',
  setup: ({ provide }) => provide('planImport', { load: missing, pageCount: missing }),
})
