/**
 * Saves the open project soon after every change.
 *
 * The same project in two tabs: a tab without unsaved changes follows what the other one saves. If
 * both changed it, the first save counts and the slower tab goes on with its version as a separate
 * project. So both versions are always kept.
 */
import { createStore } from 'zustand/vanilla'
import type { Id, Project } from '@/contracts'
import { editorStore, projectStore } from '@/core'
import { cleanUpAssets, joinTabs } from './assets'
import { askToKeepData, remindToExport } from './backup'
import { database } from './database'
import { ConflictError, explain, type Problem, problemOf } from './errors'
import {
  continueFrom,
  copyOf,
  forgetStored,
  isStored,
  knownStamp,
  onStored,
  readProject,
  rememberCurrent,
  stampOf,
  stopContinuing,
  writeOrCopy,
  writeProject,
} from './records'
import { dropRescued, keepForNextStart } from './rescue'

const DELAY_MS = 400
/** Changes that follow each other quickly are saved at least this often. */
const LONGEST_DELAY_MS = 2000
const RETRY_MS = [2000, 5000, 15_000, 30_000]
/** A save that takes longer is reported, because the database may be blocked. */
const SLOW_MS = 10_000
const CLEAN_UP_AFTER_MS = 5000

type Autosave = {
  stop(): void
  save(): Promise<boolean>
  discard(): void
}

export const autosaveState = createStore<{ running: boolean; problem?: Problem }>(() => ({
  running: false,
}))
let current: Autosave | undefined

/** Saves now. False when that isn't possible and the changes exist only in this tab. */
export const saveNow = async () => (await current?.save()) ?? false
/** Forgets unsaved changes, before the open project is deleted. */
export const discardChanges = () => current?.discard()

const notify = (notice: string) => editorStore.setState({ notice })

function start(): Autosave {
  /** The project without an unfinished drag. */
  let latest = projectStore.getState().project
  /** What the database has. The first empty project isn't stored before something is changed. */
  let saved: Project | undefined = latest
  let waitingSince: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> | undefined
  let failures = 0

  const changed = () => latest !== saved

  function begin(project: Project) {
    continueFrom(project)
    if (isStored(project)) rememberCurrent(project.id)
  }

  function schedule(delay: number) {
    clearTimeout(timer)
    timer = setTimeout(() => void save(), delay)
  }

  function saveSoon() {
    waitingSince ??= Date.now()
    if (!failures) editorStore.setState({ saveStatus: 'saving' })
    schedule(Math.max(0, Math.min(DELAY_MS, waitingSince + LONGEST_DELAY_MS - Date.now())))
  }

  function failed(error: unknown) {
    console.error(error)
    autosaveState.setState({ problem: problemOf(error) })
    editorStore.setState({ saveStatus: 'error' })
    if (!failures) notify(explain(error))
    failures += 1
  }

  function succeeded(
    project: Project,
    { revision, changes }: { revision: number; changes: number },
  ) {
    failures = 0
    autosaveState.setState({ problem: undefined })
    rememberCurrent(project.id)
    dropRescued(project.id)
    if (!changed()) editorStore.setState({ saveStatus: 'saved' })
    void askToKeepData(revision)
    remindToExport(project.id, changes)
  }

  /** Another tab saved this project first: go on with a copy. */
  async function continueAsCopy() {
    const { id } = latest
    const copy = await copyOf(latest)
    await new Promise<void>((resolve) => {
      if (!projectStore.getState().busy) return resolve()
      const unsubscribe = projectStore.subscribe(({ busy }) => {
        if (busy) return
        unsubscribe()
        resolve()
      })
    })
    // Another project was opened in the meantime, which stored this one.
    if (latest.id !== id) return
    const project = { ...latest, id: copy.id, name: copy.name }
    saved = latest
    dropRescued(id)
    projectStore.load(project)
    notify('storage:keptBoth')
  }

  async function saveAll() {
    while (changed()) {
      const project = latest
      const slow = setTimeout(() => failed(new Error('Saving takes very long')), SLOW_MS)
      try {
        const result = await writeProject(project)
        if (latest.id !== project.id) continue
        saved = project
        waitingSince = undefined
        succeeded(project, result)
      } catch (error) {
        if (latest.id !== project.id) continue
        if (error instanceof ConflictError) {
          await continueAsCopy()
          continue
        }
        failed(error)
        schedule(RETRY_MS[Math.min(failures, RETRY_MS.length) - 1] ?? 0)
        return
      } finally {
        clearTimeout(slow)
      }
    }
  }

  async function save() {
    clearTimeout(timer)
    running ??= saveAll().finally(() => {
      running = undefined
    })
    await running
    return !changed()
  }

  /** Another project was opened without waiting for the last save. */
  async function storePrevious(project: Project) {
    keepForNextStart(project)
    try {
      if ((await writeOrCopy(project)) === 'copied') notify('storage:keptBoth')
      dropRescued(project.id)
    } catch (error) {
      console.error(error)
      notify(explain(error))
    }
  }

  const unsubscribe = projectStore.subscribe(({ project, past, future, busy }) => {
    if (busy || project === latest) return
    const opened = !past.length && !future.length
    if (opened) {
      if (changed()) void storePrevious(latest)
      latest = project
      saved = isStored(project) ? project : undefined
      waitingSince = undefined
      clearTimeout(timer)
      begin(project)
      editorStore.setState({ saveStatus: 'idle' })
    }
    latest = project
    if (changed()) saveSoon()
    else if (!opened && !running && !failures) editorStore.setState({ saveStatus: 'saved' })
  })

  /** Shows what another tab saved, unless there are changes here. */
  async function follow(id: Id) {
    const canFollow = () =>
      id === latest.id && !running && !changed() && !projectStore.getState().busy
    if (!canFollow() || !knownStamp(id)) return
    try {
      const stored = await database.projects.get(id)
      if (!canFollow()) return
      if (!stored) {
        // It is stored again if something is changed here.
        forgetStored(id)
        editorStore.setState({ saveStatus: 'idle', notice: 'storage:deletedElsewhere' })
        return
      }
      if (stampOf(stored) === knownStamp(id)) return
      const project = await readProject(id)
      if (project && canFollow()) projectStore.load(project)
    } catch (error) {
      console.error(error)
      if (canFollow()) notify(explain(error))
    }
  }

  const unfollow = onStored((id, elsewhere) => elsewhere && void follow(id))
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') void save()
    // A sleeping tab gets no messages.
    else void follow(latest.id)
  }
  const onClose = () => {
    if (!changed()) return
    keepForNextStart(latest)
    void save()
  }
  const onLeave = (event: BeforeUnloadEvent) => {
    if (failures && changed()) event.preventDefault()
  }
  globalThis.addEventListener?.('pagehide', onClose)
  globalThis.addEventListener?.('beforeunload', onLeave)
  globalThis.document?.addEventListener('visibilitychange', onVisibility)

  begin(latest)
  joinTabs()
  const cleaning = setTimeout(() => void cleanUpAssets(), CLEAN_UP_AFTER_MS)

  return {
    save,
    discard() {
      saved = latest
      clearTimeout(timer)
      dropRescued(latest.id)
    },
    stop() {
      unsubscribe()
      unfollow()
      clearTimeout(timer)
      clearTimeout(cleaning)
      globalThis.removeEventListener?.('pagehide', onClose)
      globalThis.removeEventListener?.('beforeunload', onLeave)
      globalThis.document?.removeEventListener('visibilitychange', onVisibility)
      stopContinuing()
    },
  }
}

/** Starting twice changes nothing. */
export function startAutosave(): () => void {
  current ??= start()
  const mine = current
  autosaveState.setState({ running: true })
  return () => {
    if (current !== mine) return
    mine.stop()
    current = undefined
    autosaveState.setState({ running: false, problem: undefined })
  }
}
