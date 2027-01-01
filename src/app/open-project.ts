import { samples } from '@fixtures'
import { editorStore, projectStore, service } from '@/core'

/** Opens `?sample=<name>`, otherwise the project that was changed last, otherwise an empty one. */
export async function openProject(search: string) {
  const name = new URLSearchParams(search).get('sample')
  const sample = Object.entries(samples).find(([key]) => key === name)?.[1]
  if (sample) {
    projectStore.load(sample())
    return
  }
  const storage = service('storage')
  try {
    const [latest] = await storage.listProjects()
    const project = latest && (await storage.loadProject(latest.id))
    if (project) projectStore.load(project)
  } catch (error) {
    // The unreadable project stays stored: the empty one that is open now has another id.
    console.error(error)
    editorStore.setState({ notice: 'app:openFailed' })
  }
  storage.startAutosave()
}
