/** What the project list can do. Without interface, so that another one can use it too. */

import type { Id, Project } from '@/contracts'
import { editorStore, emptyProject, projectStore, SELECT_TOOL } from '@/core'
import { hasMissingAssets } from './assets'
import { autosaveState, discardChanges, saveNow, startAutosave } from './autosave'
import { askToKeepData } from './backup'
import { copyOf, freeName, markOpened, rememberCurrent, writeProject } from './records'
import { storage } from './service'
import { starter, type Template } from './templates'

const openProject = () => projectStore.getState().project

async function load(id: Id): Promise<Project> {
  const project = await storage.loadProject(id)
  if (!project) throw new Error(`Project ${id} is gone`)
  return project
}

/** Makes sure that nothing is lost when another project takes the place of the open one. */
async function keepOpenProject() {
  if (autosaveState.getState().running) {
    if (!(await saveNow())) throw new Error('The open project could not be saved')
  } else if (projectStore.getState().past.length) {
    // A sample isn't saved by itself, but somebody worked on it.
    await writeProject(await copyOf(openProject()))
  }
}

/** Shows a stored project and saves its changes from now on. */
function show(project: Project) {
  editorStore.setState({ toolId: SELECT_TOOL, selection: [], openDoors: {} })
  projectStore.load(project)
  startAutosave()
  rememberCurrent(project.id)
  markOpened(project.id).catch((error) => console.error(error))
  // Otherwise a reload would open the sample again.
  const url = new URL(location.href)
  if (url.searchParams.has('sample')) {
    url.searchParams.delete('sample')
    history.replaceState(null, '', url)
  }
}

export async function switchTo(id: Id) {
  const project = await load(id)
  await keepOpenProject()
  show(project)
}

export async function createProject(name: string, template?: Template) {
  await keepOpenProject()
  const names = (await storage.listProjects()).map((project) => project.name)
  const title = freeName(name, names)
  const project = template ? starter(title, template) : emptyProject(title)
  await writeProject(project)
  show(project)
}

/** Stores the open sample as a project. */
export async function keepSample() {
  const project = await copyOf(openProject())
  await writeProject(project)
  show(project)
}

export async function renameProject(id: Id, name: string) {
  if (id === openProject().id) {
    projectStore.edit('storage:rename', (_, project) => {
      project.name = name
    })
    return
  }
  await writeProject({ ...(await load(id)), name })
}

const read = async (id: Id) => (id === openProject().id ? openProject() : load(id))

export async function duplicateProject(id: Id) {
  await writeProject(await copyOf(await read(id)))
}

/** `name` is for the empty project that is opened when nothing else is left. */
export async function deleteProject(id: Id, name: string) {
  if (id !== openProject().id) return storage.deleteProject(id)
  await saveNow()
  let next: Project | undefined
  for (const other of await storage.listProjects()) {
    if (next || other.id === id) continue
    // One that can't be read must not keep the user from deleting this one.
    next = await load(other.id).catch(() => undefined)
  }
  discardChanges()
  show(next ?? emptyProject(name))
  await storage.deleteProject(id)
}

export async function downloadProject(id: Id) {
  // So that the backup status is right. If it can't be saved, a file is needed even more.
  if (id === openProject().id) await saveNow()
  const project = await read(id)
  const url = URL.createObjectURL(await storage.exportProject(project))
  const link = document.createElement('a')
  link.href = url
  link.download = `${project.name.replace(/[^\p{L}\p{N} ()_-]+/gu, ' ').trim() || 'flat'}.flatspace`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  if (await hasMissingAssets(project)) {
    editorStore.setState({ notice: 'storage:file.incomplete' })
  }
}

export async function openFile(file: Blob) {
  const project = await storage.importProject(file)
  void askToKeepData()
  await keepOpenProject()
  show(project)
}
