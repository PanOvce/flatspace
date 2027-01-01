import 'fake-indexeddb/auto'
import { samples } from '@fixtures'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { editorStore, projectStore } from '@/core'
import { database } from './database'
import { storage } from './service'

beforeEach(async () => {
  await Promise.all([database.projects.clear(), database.assets.clear()])
})

describe('storage', () => {
  it.each(Object.entries(samples))('saves and loads %s unchanged', async (_, create) => {
    const project = create()
    await storage.saveProject(project)
    expect(await storage.loadProject(project.id)).toEqual(project)
  })

  it('refuses a project from a newer version instead of damaging it', async () => {
    await database.projects.put({
      id: 'x',
      name: '',
      updatedAt: 1,
      data: { ...samples.rectangle(), formatVersion: 99 },
    })
    await expect(storage.loadProject('x')).rejects.toMatchObject({ reason: 'newer-version' })
  })

  it('saves edits by itself, but not in the middle of a drag', async () => {
    projectStore.load(samples.rectangle())
    const stop = storage.startAutosave()
    const gesture = projectStore.beginGesture('drag')
    gesture.update((_, project) => void (project.name = 'half way'))
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(await storage.listProjects()).toEqual([])
    gesture.update((_, project) => void (project.name = 'done'))
    gesture.commit()
    await vi.waitFor(() => expect(editorStore.getState().saveStatus).toBe('saved'), 2000)
    stop()
    expect((await storage.listProjects())[0]?.name).toBe('done')
  })

  it('stores the same file once', async () => {
    const first = await storage.putAsset(new Blob(['same']))
    expect(await storage.putAsset(new Blob(['same']))).toBe(first)
    expect(await database.assets.count()).toBe(1)
  })
})
