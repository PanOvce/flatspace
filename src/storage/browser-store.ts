/** Small notes outside the database. Browsers can forbid this storage, so it never throws. */
type Kind = 'localStorage' | 'sessionStorage'

export function readNote(kind: Kind, key: string): string | null {
  try {
    return globalThis[kind]?.getItem(key) ?? null
  } catch {
    return null
  }
}

/** Returns false when it could not be written. */
export function writeNote(kind: Kind, key: string, value: string | null): boolean {
  try {
    const store = globalThis[kind]
    if (!store) return false
    if (value === null) store.removeItem(key)
    else store.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export function noteKeys(kind: Kind, prefix: string): string[] {
  try {
    return Object.keys(globalThis[kind] ?? {}).filter((key) => key.startsWith(prefix))
  } catch {
    return []
  }
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** True at most once a week for each name, so that nothing asks again and again. */
export function firstTimeThisWeek(name: string, now = Date.now()): boolean {
  const key = `flatspace.asked.${name}`
  if (now - Number(readNote('localStorage', key) ?? 0) < WEEK_MS) return false
  return writeNote('localStorage', key, String(now))
}
