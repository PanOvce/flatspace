import { Dexie, type EntityTable } from 'dexie'

type StoredProject = {
  id: string
  name: string
  updatedAt: number
  thumbnail?: Blob
  /** Checked with `parseProject` when read: an older or newer app may have written it. */
  data: unknown
}
type StoredAsset = { id: string; file: Blob }

export const database = new Dexie('flatspace') as Dexie & {
  projects: EntityTable<StoredProject, 'id'>
  assets: EntityTable<StoredAsset, 'id'>
}

// To change this, add `version(2)` with an upgrade and keep version 1.
database.version(1).stores({ projects: 'id, updatedAt', assets: 'id' })
