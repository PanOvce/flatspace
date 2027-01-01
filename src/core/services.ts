import type { ModuleContext, Services } from '@/contracts'
import { registries } from './registries'

const provided: Partial<Services> = {}

export function service<K extends keyof Services>(name: K): Services[K] {
  const found = provided[name]
  if (!found) throw new Error(`No module provides "${name}", or it was asked for during setup`)
  return found as Services[K]
}

export const moduleContext: ModuleContext = {
  registries,
  provide(name, implementation) {
    if (provided[name]) throw new Error(`"${name}" already has a provider`)
    provided[name] = implementation
  },
}
