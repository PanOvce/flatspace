import { useSyncExternalStore } from 'react'
import type { Entry, Registries, Registry, RegistryTypes } from '@/contracts'

export function createRegistry<T extends Entry>(name: string): Registry<T> {
  const entries = new Map<string, T>()
  const listeners = new Set<() => void>()
  let sorted: readonly T[] = []
  const changed = () => {
    sorted = [...entries.values()].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id),
    )
    for (const listener of listeners) listener()
  }
  return {
    add(entry) {
      if (entries.has(entry.id)) throw new Error(`${name}: "${entry.id}" is already registered`)
      entries.set(entry.id, entry)
      changed()
      return () => {
        if (entries.get(entry.id) !== entry) return
        entries.delete(entry.id)
        changed()
      }
    },
    get: (id) => entries.get(id),
    list: () => sorted,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const registries: Registries = {
  tools: createRegistry('tools'),
  planLayers: createRegistry('planLayers'),
  sceneLayers: createRegistry('sceneLayers'),
  views: createRegistry('views'),
  panels: createRegistry('panels'),
  overlays: createRegistry('overlays'),
  starts: createRegistry('starts'),
  actions: createRegistry('actions'),
  itemTypes: createRegistry('itemTypes'),
  materials: createRegistry('materials'),
  normalizers: createRegistry('normalizers'),
}

/** The sorted entries of a registry, kept up to date. */
export function useRegistry<K extends keyof RegistryTypes>(name: K): readonly RegistryTypes[K][] {
  const registry = registries[name] as unknown as Registry<RegistryTypes[K]>
  return useSyncExternalStore(registry.subscribe, registry.list)
}
