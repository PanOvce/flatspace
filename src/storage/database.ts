import { Dexie, type EntityTable } from 'dexie'

export type StoredProject = {
  id: string
  name: string
  updatedAt: number
  /** Checked with `parseProject` when read: an older or newer app may have written it. */
  data: unknown
  // The first published version didn't write the fields below.
  /** Goes up by one with every save. */
  revision?: number
  /** When it was last opened from the project list. */
  openedAt?: number
  /** The revision in the newest exported file, and when that was made. */
  exportedRevision?: number
  exportedAt?: number
}
export type StoredAsset = { id: string; file: Blob; addedAt?: number }

export const database = new Dexie('flatspace') as Dexie & {
  projects: EntityTable<StoredProject, 'id'>
  assets: EntityTable<StoredAsset, 'id'>
}

// To change the tables or indexes, add `version(2)` with an upgrade and keep version 1.
// Optional fields without an index, like those above, need no new version.
database.version(1).stores({ projects: 'id, updatedAt', assets: 'id' })

/** Dexie doesn't try again by itself after the database could not be opened. */
export async function reopenIfFailed() {
  if (!database.hasFailed()) return
  database.close({ disableAutoOpen: false })
  await database.open()
}
