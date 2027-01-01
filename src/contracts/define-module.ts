import type { Registries } from './registries'
import type { Services } from './services'

export type ModuleContext = {
  registries: Registries
  /** Offer a service to other modules. Each service has one provider. */
  provide<K extends keyof Services>(name: K, service: Services[K]): void
}

/**
 * Every folder has a `module.ts` that exports one of these by default. The app finds it by
 * itself. Translations are in `locales/<language>.json`, with the last folder name as namespace.
 */
export type FlatspaceModule = {
  /** The folder below `src`, such as `geometry` or `features/room-list`. */
  name: string
  /** Only register and provide here; other modules may not be ready yet. */
  setup(context: ModuleContext): void
}

export const defineModule = (module: FlatspaceModule) => module
