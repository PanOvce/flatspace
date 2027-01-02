import type { Project, StorageService } from '@/contracts'
import { newId } from '@/core'
import { cleanUpAssets, getAsset, putAsset } from './assets'
import { startAutosave } from './autosave'
import { database } from './database'
import { packProject, unpackProject } from './project-file'
import {
  inOrder,
  markExported,
  readProject,
  readSummaries,
  removeProject,
  type StoredSummary,
  writeProject,
} from './records'
import { dropRescued, storeRescued } from './rescue'

let started: Promise<void> | undefined
/** Before the first read, so that the list already has the last changes of a closed tab. */
const ready = () => (started ??= storeRescued())

async function importProject(file: Blob): Promise<Project> {
  const { project: found, assets } = await unpackProject(file)
  // Always a new project, so that an import can't replace anything.
  const project = { ...found, id: newId() }
  await inOrder(() =>
    database.transaction('rw', database.assets, async () => {
      const addedAt = Date.now()
      for (const [id, asset] of assets) {
        const known = await database.assets.update(id, { addedAt })
        if (!known) await database.assets.put({ id, file: asset, addedAt })
      }
    }),
  )
  await writeProject(project)
  await markExported(project)
  return project
}

export const storage = {
  async listProjects(): Promise<StoredSummary[]> {
    await ready()
    return readSummaries()
  },
  async loadProject(id) {
    await ready()
    return readProject(id)
  },
  async saveProject(project) {
    await writeProject(project)
  },
  async deleteProject(id) {
    await removeProject(id)
    dropRescued(id)
    void cleanUpAssets()
  },
  startAutosave,
  putAsset,
  getAsset,
  async exportProject(project) {
    const file = await packProject(project, getAsset)
    // A project that can't be saved can still be exported.
    await markExported(project).catch((error) => console.error(error))
    return file
  },
  importProject,
} satisfies StorageService
