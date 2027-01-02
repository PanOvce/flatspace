import 'fake-indexeddb/auto'
import { samples } from '@fixtures'
import { expect, it, vi } from 'vitest'
import type * as Core from '@/core'
import { database } from './database'
import { packProject } from './project-file'
import { storage } from './service'

// There is no older format yet. This one stands for it: version 0 called the name `title`.
// The real steps are in `core/format.ts`; here we check that everything stored goes through them.
vi.mock('@/core', async (original) => {
  const core = await original<typeof Core>()
  const parseProject = (data: unknown) => {
    const { title, ...rest } = data as Record<string, unknown>
    if (rest.formatVersion !== 0) return core.parseProject(data)
    return core.parseProject({ ...rest, name: title, formatVersion: 1 })
  }
  return { ...core, parseProject }
})

const { name: _, ...rest } = samples.awkward()
const old = { ...rest, title: 'From long ago', formatVersion: 0 }
const upgraded = { ...samples.awkward(), name: 'From long ago' }

it('opens an older project, and replaces it only when it is saved', async () => {
  await database.projects.put({ id: old.id, name: old.title, updatedAt: 1, data: old })
  const project = await storage.loadProject(old.id)
  expect(project).toEqual(upgraded)
  expect((await database.projects.get(old.id))?.data).toEqual(old)
  await storage.saveProject(project!)
  expect((await database.projects.get(old.id))?.data).toEqual(upgraded)
})

it('imports an older file', async () => {
  const file = await packProject(old as never, async () => undefined)
  const project = await storage.importProject(file)
  expect({ ...project, id: old.id }).toEqual(upgraded)
})
