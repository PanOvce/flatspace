/** Images, textures and models, stored once by the hash of their content. */
import type { Id, Project } from '@/contracts'
import { projectStore } from '@/core'
import { database } from './database'
import { inOrder } from './records'
import { rescuedTexts } from './rescue'

const TABS = 'flatspace.tabs'
/** A file that was just added may not be used in a project yet. */
const NEW_FOR_MS = 24 * 60 * 60 * 1000

export async function contentHash(file: Blob): Promise<Id> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function putAsset(file: Blob): Promise<Id> {
  joinTabs()
  const id = await contentHash(file)
  await inOrder(() => database.assets.put({ id, file, addedAt: Date.now() }))
  return id
}

export const getAsset = async (id: Id) => (await database.assets.get(id))?.file

const ASSET_ID = /(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/g

/**
 * Adds every asset id in `data` to `found`. Looks at all texts and not only at known fields, so it
 * also works for item options and for projects of a newer version.
 */
export function findAssetIds(data: unknown, found = new Set<Id>()): Set<Id> {
  // Undo steps share most of their content; each part is visited once.
  const visited = new Set<unknown>()
  const waiting = [data]
  while (waiting.length) {
    const value = waiting.pop()
    if (typeof value === 'string') {
      for (const [id] of value.matchAll(ASSET_ID)) found.add(id)
    } else if (typeof value === 'object' && value !== null && !visited.has(value)) {
      visited.add(value)
      for (const key in value) waiting.push((value as Record<string, unknown>)[key])
    }
  }
  return found
}

export async function hasMissingAssets(project: Project): Promise<boolean> {
  const ids = [...findAssetIds(project)]
  return (await database.assets.bulkGet(ids)).includes(undefined)
}

let joined = false

/** While a tab is open it holds this lock, so that others know its undo steps may need files. */
export function joinTabs() {
  if (joined || !globalThis.navigator?.locks) return
  joined = true
  navigator.locks
    .request(TABS, { mode: 'shared' }, () => new Promise<never>(() => {}))
    .catch((error) => console.warn('Unused files will not be cleaned up', error))
}

/** Deletes pictures that nothing can reach any more, when this is the only open tab. */
export async function cleanUpAssets(): Promise<void> {
  if (!globalThis.navigator?.locks) return
  try {
    const { held = [] } = await navigator.locks.query()
    if (held.filter(({ name }) => name === TABS).length <= 1) await deleteUnusedAssets()
  } catch (error) {
    console.warn('Unused files were not cleaned up', error)
  }
}

export function deleteUnusedAssets(now = Date.now()): Promise<void> {
  return inOrder(() =>
    database.transaction('rw', database.projects, database.assets, async () => {
      const used = findAssetIds(rescuedTexts())
      await database.projects.each(({ data }) => void findAssetIds(data, used))
      const unused: Id[] = []
      await database.assets.each(({ id, file, addedAt = 0 }) => {
        // Models also belong to "My models", which this module can't see. So they stay.
        if (!file.type.startsWith('image/') || now - addedAt < NEW_FOR_MS) return
        if (!used.has(id)) unused.push(id)
      })
      const { project, past, future } = projectStore.getState()
      const open = findAssetIds([project, past, future])
      await database.assets.bulkDelete(unused.filter((id) => !open.has(id)))
    }),
  )
}
