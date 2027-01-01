import { useEffect, useMemo } from 'react'

type Entry = { value: unknown; users: number }
const entries = new Map<string, Entry>()

/**
 * Something expensive that equal items use together, such as a geometry. Made for the first user
 * and disposed after the last one.
 */
export function useShared<T>(key: string, create: () => T, dispose: (value: T) => void): T {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key stands for everything `create` uses
  const entry = useMemo(() => {
    const found = entries.get(key) ?? { value: create(), users: 0 }
    entries.set(key, found)
    return found
  }, [key])
  // biome-ignore lint/correctness/useExhaustiveDependencies: `dispose` never depends on the render
  useEffect(() => {
    // React may run this again after the cleanup below. three.js then uploads the value again.
    entry.users++
    if (!entries.has(key)) entries.set(key, entry)
    return () => {
      entry.users--
      if (entry.users > 0) return
      dispose(entry.value as T)
      if (entries.get(key) === entry) entries.delete(key)
    }
  }, [entry, key])
  return entry.value as T
}

/** How many things are shared right now. For tests. */
export const sharedCount = () => entries.size
