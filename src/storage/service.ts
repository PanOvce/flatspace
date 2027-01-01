/** STAND-IN (package D): saves and loads. No project files, thumbnails or backup reminders yet. */
import { NotImplementedError, type Project, type StorageService } from '@/contracts'
import { editorStore, parseProject, projectStore } from '@/core'
import { database } from './database'

const AUTOSAVE_DELAY_MS = 400

async function contentHash(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function saveProject(project: Project) {
  const { id, name } = project
  await database.projects.put({ id, name, updatedAt: Date.now(), data: project })
}

function startAutosave() {
  let saved = projectStore.getState().project
  let timer: ReturnType<typeof setTimeout> | undefined

  async function save() {
    clearTimeout(timer)
    timer = undefined
    const { project } = projectStore.getState()
    if (project === saved) return
    try {
      await saveProject(project)
      saved = project
      const current = projectStore.getState().project === project
      if (current) editorStore.setState({ saveStatus: 'saved' })
    } catch (error) {
      console.error(error)
      editorStore.setState({ saveStatus: 'error', notice: 'storage:saveFailed' })
    }
  }

  const unsubscribe = projectStore.subscribe(({ project, busy }) => {
    if (busy || project === saved) return
    editorStore.setState({ saveStatus: 'saving' })
    clearTimeout(timer)
    timer = setTimeout(save, AUTOSAVE_DELAY_MS)
  })
  // The last chance to save when the tab is closed or put away.
  const onHide = () => void (timer !== undefined && save())
  globalThis.addEventListener?.('pagehide', onHide)
  globalThis.document?.addEventListener('visibilitychange', onHide)
  return () => {
    unsubscribe()
    clearTimeout(timer)
    globalThis.removeEventListener?.('pagehide', onHide)
    globalThis.document?.removeEventListener('visibilitychange', onHide)
  }
}

export const storage: StorageService = {
  async listProjects() {
    const projects = await database.projects.orderBy('updatedAt').reverse().toArray()
    return projects.map(({ data: _, ...summary }) => summary)
  },
  async loadProject(id) {
    const stored = await database.projects.get(id)
    return stored && parseProject(stored.data)
  },
  saveProject,
  deleteProject: (id) => database.projects.delete(id),
  startAutosave,
  async putAsset(file) {
    const id = await contentHash(file)
    await database.assets.put({ id, file })
    return id
  },
  getAsset: async (id) => (await database.assets.get(id))?.file,
  async exportProject() {
    throw new NotImplementedError('Exporting a project')
  },
  async importProject() {
    throw new NotImplementedError('Importing a project')
  },
}
