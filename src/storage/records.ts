/**
 * Reading and writing stored projects. Every write checks that the stored project is still the one
 * this tab knows, so a tab can never silently overwrite what another one saved.
 */
import type { Id, Project, ProjectSummary } from '@/contracts'
import { newId, parseProject } from '@/core'
import { readNote, writeNote } from './browser-store'
import { database, reopenIfFailed, type StoredProject } from './database'
import { ConflictError } from './errors'
import { thumbnail } from './thumbnail'

const CURRENT = 'flatspace.current'

// --- one write at a time ---

let queue: Promise<unknown> = Promise.resolve()

/** Writes of this tab run one after the other, so an older save can't overtake a newer one. */
export function inOrder<T>(write: () => Promise<T>): Promise<T> {
  const result = queue.then(async () => {
    await reopenIfFailed()
    return write()
  })
  queue = result.catch(() => {})
  return result
}

// --- telling other parts and other tabs ---

type Listener = (id: Id, elsewhere: boolean) => void
const listeners = new Set<Listener>()
let channel: BroadcastChannel | undefined

function openChannel() {
  if (channel || typeof BroadcastChannel === 'undefined') return channel
  channel = new BroadcastChannel('flatspace.projects')
  channel.onmessage = ({ data }) => {
    for (const listener of listeners) listener(String(data), true)
  }
  return channel
}

/** Called after a project was stored or deleted, in this tab or another one. */
export function onStored(listener: Listener): () => void {
  openChannel()
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function announce(id: Id) {
  openChannel()?.postMessage(id)
  for (const listener of listeners) listener(id, false)
}

// --- what this tab knows ---

/** Names one stored state of a project. The time is included because old versions don't count. */
export const stampOf = (stored: StoredProject) => `${stored.revision ?? 0}:${stored.updatedAt}`

const known = new Map<Id, string>()
const stamps = new WeakMap<Project, string>()
let openId: Id | undefined

export const knownStamp = (id: Id) => known.get(id)
export const forgetStored = (id: Id) => void known.delete(id)
export const isStored = (project: Project) => stamps.has(project)

/** From now on, saves of this id continue from the state this project was read from. */
export function continueFrom(project: Project, stamp = stamps.get(project)) {
  openId = project.id
  if (stamp) known.set(project.id, stamp)
  else known.delete(project.id)
}

export function stopContinuing() {
  openId = undefined
}

/** The project that this tab shows again after a reload. */
export const rememberCurrent = (id: Id) => void writeNote('sessionStorage', CURRENT, id)

// --- reading ---

export async function readProject(id: Id): Promise<Project | undefined> {
  await reopenIfFailed()
  const stored = await database.projects.get(id)
  if (!stored) return undefined
  const project = parseProject(stored.data)
  stamps.set(project, stampOf(stored))
  // Reading the open project must not hide that another tab changed it.
  if (id !== openId) known.set(id, stampOf(stored))
  return project
}

export type StoredSummary = ProjectSummary & {
  /** `changes` counts the saves since the last exported file. */
  backup: { exportedAt?: number; changes: number }
}

const changesSinceExport = (stored: StoredProject) =>
  (stored.revision ?? 0) - (stored.exportedRevision ?? 0)

/** The project of this tab first, then the one that was used last. */
export async function readSummaries(): Promise<StoredSummary[]> {
  await reopenIfFailed()
  const current = readNote('sessionStorage', CURRENT)
  const used = ({ id, updatedAt, openedAt = 0 }: StoredProject) =>
    id === current ? Number.POSITIVE_INFINITY : Math.max(updatedAt, openedAt)
  const projects = await database.projects.toArray()
  return projects
    .sort((a, b) => (used(a) === used(b) ? 0 : used(b) - used(a)))
    .map((stored) => ({
      id: stored.id,
      name: stored.name,
      updatedAt: stored.updatedAt,
      thumbnail: thumbnail(stored.data),
      backup: { exportedAt: stored.exportedAt, changes: changesSinceExport(stored) },
    }))
}

// --- writing ---

/** Equal content. Fields can be in another order after a project was checked. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>]
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => same(x[key], y[key]))
}

/** Throws a `ConflictError` when the stored project isn't the one this tab knows. */
export function writeProject(project: Project): Promise<{ revision: number; changes: number }> {
  const { id, name } = project
  return inOrder(async () => {
    const stored = await database.transaction('rw', database.projects, async () => {
      const before = await database.projects.get(id)
      if (before && stampOf(before) !== known.get(id)) {
        if (!same(before.data, project)) throw new ConflictError(id)
        return before
      }
      const revision = (before?.revision ?? 0) + 1
      const after = { ...before, id, name, updatedAt: Date.now(), revision, data: project }
      await database.projects.put(after)
      return after
    })
    known.set(id, stampOf(stored))
    stamps.set(project, stampOf(stored))
    announce(id)
    return { revision: stored.revision ?? 0, changes: changesSinceExport(stored) }
  })
}

/** `Home`, `Home (2)`, `Home (3)`: works in every language. */
export function freeName(name: string, taken: readonly string[]): string {
  if (!name || !taken.includes(name)) return name
  const base = name.replace(/ \(\d+\)$/, '')
  let number = 2
  while (taken.includes(`${base} (${number})`)) number += 1
  return `${base} (${number})`
}

/** The same content as a new project, with a name that isn't used yet. */
export async function copyOf(project: Project): Promise<Project> {
  const names = await database.projects.toArray().then(
    (all) => all.map(({ name }) => name),
    () => [],
  )
  return { ...project, id: newId(), name: freeName(project.name, names) }
}

/** Saves, and keeps both versions if another tab was faster. */
export async function writeOrCopy(project: Project): Promise<'saved' | 'copied'> {
  try {
    await writeProject(project)
    return 'saved'
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error
    await writeProject(await copyOf(project))
    return 'copied'
  }
}

export async function removeProject(id: Id): Promise<void> {
  await inOrder(() => database.projects.delete(id))
  if (id !== openId) known.delete(id)
  announce(id)
}

export const markOpened = (id: Id) =>
  inOrder(() => database.projects.update(id, { openedAt: Date.now() }))

/** Notes that a file with this state of the project exists. */
export async function markExported(project: Project): Promise<void> {
  await inOrder(() =>
    database.transaction('rw', database.projects, async () => {
      const stored = await database.projects.get(project.id)
      if (!stored) return
      const revision = stored.revision ?? 0
      await database.projects.update(project.id, {
        exportedAt: Date.now(),
        exportedRevision: same(stored.data, project) ? revision : revision - 1,
      })
    }),
  )
  announce(project.id)
}
