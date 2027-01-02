import 'fake-indexeddb/auto'
import { samples } from '@fixtures'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '@/contracts'

/** Each tab has its own copy of the code; they share the database, like real tabs. */
async function openTab() {
  vi.resetModules()
  const core = await import('@/core')
  const { database } = await import('./database')
  const { storage } = await import('./service')
  const { autosaveState, saveNow } = await import('./autosave')
  const rename = (name: string) =>
    core.projectStore.edit('test', (_, project) => void (project.name = name))
  const open = async (id: string) => {
    const project = await storage.loadProject(id)
    core.projectStore.load(project!)
  }
  const start = () => void stops.push(storage.startAutosave())
  const name = () => core.projectStore.getState().project.name
  const status = () => core.editorStore.getState().saveStatus
  const notice = () => core.editorStore.getState().notice
  return {
    ...core,
    database,
    storage,
    autosaveState,
    saveNow,
    rename,
    open,
    start,
    name,
    status,
    notice,
  }
}

const stops: (() => void)[] = []
const notes = new Map<string, string>()
const localStorage = {
  getItem: (key: string) => notes.get(key) ?? null,
  setItem(key: string, value: string) {
    notes.set(key, value)
    Object.assign(localStorage, { [key]: value })
  },
  removeItem(key: string) {
    notes.delete(key)
    delete (localStorage as Record<string, unknown>)[key]
  },
}

const sample = (name = 'Home'): Project => ({ ...samples.furnished(), id: 'home', name })
const names = async (tab: Awaited<ReturnType<typeof openTab>>) =>
  (await tab.database.projects.toArray()).map(({ name }) => name).sort()
const quota = () => new DOMException('Full', 'QuotaExceededError')

beforeEach(async () => {
  vi.stubGlobal('localStorage', localStorage)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { database } = await openTab()
  await Promise.all([database.projects.clear(), database.assets.clear()])
})
afterEach(() => {
  for (const stop of stops.splice(0)) stop()
  for (const key of [...notes.keys()]) localStorage.removeItem(key)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('autosave', () => {
  it('does not store an empty project before it is changed', async () => {
    const tab = await openTab()
    tab.start()
    await tab.saveNow()
    expect(await names(tab)).toEqual([])
    tab.rename('Started')
    await tab.saveNow()
    expect(await names(tab)).toEqual(['Started'])
  })

  it('opens and continues a project that the first published version stored', async () => {
    const tab = await openTab()
    await tab.database.projects.put({ id: 'home', name: 'Home', updatedAt: 1, data: sample() })
    const [summary] = await tab.storage.listProjects()
    expect(summary).toMatchObject({ id: 'home', name: 'Home', updatedAt: 1 })
    await tab.open('home')
    tab.start()
    tab.rename('Changed')
    await tab.saveNow()
    expect(await names(tab)).toEqual(['Changed'])
  })

  it('never lets an older save overtake a newer one', async () => {
    const tab = await openTab()
    tab.start()
    const saves: Promise<unknown>[] = []
    for (let i = 0; i < 20; i++) {
      tab.rename(`Name ${i}`)
      saves.push(tab.saveNow(), tab.storage.saveProject(tab.projectStore.getState().project))
      if (i % 3 === 0) await Promise.resolve()
    }
    await Promise.all(saves)
    expect(await names(tab)).toEqual(['Name 19'])
  })

  it('saves the state before a drag when the page is hidden during it', async () => {
    const tab = await openTab()
    tab.start()
    tab.rename('Before')
    const gesture = tab.projectStore.beginGesture('drag')
    gesture.update((_, project) => void (project.name = 'Half way'))
    await tab.saveNow()
    expect(await names(tab)).toEqual(['Before'])
    gesture.commit()
    await tab.saveNow()
    expect(await names(tab)).toEqual(['Half way'])
  })

  it('tells the user when the storage is full, tries again and then recovers', async () => {
    const tab = await openTab()
    tab.start()
    const put = vi.spyOn(tab.database.projects, 'put').mockRejectedValue(quota())
    tab.rename('Kept')
    expect(await tab.saveNow()).toBe(false)
    expect(tab.status()).toBe('error')
    expect(tab.notice()).toBe('storage:problem.full')
    expect(tab.autosaveState.getState().problem).toBe('full')
    put.mockRestore()
    await vi.waitFor(() => expect(tab.status()).toBe('saved'), 4000)
    expect(tab.autosaveState.getState().problem).toBeUndefined()
    expect(await names(tab)).toEqual(['Kept'])
  })

  it('works again after the database could not be opened', async () => {
    const tab = await openTab()
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new DOMException('Blocked', 'InvalidStateError')
    })
    await expect(tab.storage.listProjects()).rejects.toThrow()
    tab.start()
    tab.rename('Kept')
    expect(await tab.saveNow()).toBe(false)
    expect(tab.notice()).toBe('storage:problem.failed')
    open.mockRestore()
    expect(await tab.saveNow()).toBe(true)
    expect(await names(tab)).toEqual(['Kept'])
  })

  it('stores the changes of a project that was replaced without waiting', async () => {
    const tab = await openTab()
    await tab.storage.saveProject({ ...sample('Other'), id: 'other' })
    tab.start()
    tab.rename('First')
    await tab.open('other')
    await vi.waitFor(async () => expect(await names(tab)).toEqual(['First', 'Other']))
  })

  it('saves what a closing page could not finish at the next start', async () => {
    const listeners: Record<string, () => void> = {}
    vi.stubGlobal('addEventListener', (type: string, run: () => void) => {
      listeners[type] = run
    })
    const closing = await openTab()
    await closing.storage.saveProject(sample())
    await closing.open('home')
    closing.start()
    closing.rename('Last moment')
    vi.spyOn(closing.database.projects, 'put').mockRejectedValue(new Error('Page is gone'))
    listeners.pagehide?.()
    await closing.saveNow()
    expect(await names(closing)).toEqual(['Home'])

    const next = await openTab()
    expect((await next.storage.listProjects()).map(({ name }) => name)).toEqual(['Last moment'])
    expect([...notes.keys()].filter((key) => key.includes('rescue'))).toEqual([])
  })
})

describe('the same project in two tabs', () => {
  async function twoTabs() {
    const first = await openTab()
    await first.storage.saveProject(sample())
    await first.open('home')
    first.start()
    const second = await openTab()
    await second.open('home')
    second.start()
    return { first, second }
  }

  it('follows the other tab when nothing was changed here', async () => {
    const { first, second } = await twoTabs()
    first.rename('From the first')
    await first.saveNow()
    await vi.waitFor(() => expect(second.name()).toBe('From the first'))
    second.rename('And the second')
    await second.saveNow()
    await vi.waitFor(() => expect(first.name()).toBe('And the second'))
    expect(await names(first)).toEqual(['And the second'])
  })

  it('keeps both versions when both were changed', async () => {
    const { first, second } = await twoTabs()
    first.rename('From the first')
    second.rename('From the second')
    await Promise.all([first.saveNow(), second.saveNow()])
    await vi.waitFor(async () =>
      expect(await names(first)).toEqual(['From the first', 'From the second']),
    )
    expect([first.notice(), second.notice()]).toContain('storage:keptBoth')
    expect(first.name()).toBe('From the first')
    expect(second.name()).toBe('From the second')
    // Each tab now has its own project and no longer disturbs the other.
    second.rename('Later')
    await second.saveNow()
    expect(await names(first)).toEqual(['From the first', 'Later'])
  })

  it('does not overwrite a newer state through saveProject either', async () => {
    const { first, second } = await twoTabs()
    const old = second.projectStore.getState().project
    vi.spyOn(second.projectStore, 'load').mockImplementation(() => {})
    first.rename('Newer')
    await first.saveNow()
    await expect(second.storage.saveProject({ ...old, name: 'Older' })).rejects.toThrow(
      'another tab',
    )
    expect(await names(first)).toEqual(['Newer'])
  })

  it('does not bring back a project that was deleted elsewhere, unless it is changed', async () => {
    const { first, second } = await twoTabs()
    await first.storage.deleteProject('home')
    await vi.waitFor(() => expect(second.notice()).toBe('storage:deletedElsewhere'))
    await second.saveNow()
    expect(await names(second)).toEqual([])
    second.rename('Still needed')
    await second.saveNow()
    expect(await names(second)).toEqual(['Still needed'])
  })
})

describe('reminder to export', () => {
  it('comes once after a lot of work', async () => {
    const tab = await openTab()
    await tab.storage.saveProject(sample())
    await tab.database.projects.update('home', { revision: 200 })
    await tab.open('home')
    tab.start()
    tab.rename('A')
    await tab.saveNow()
    expect(tab.notice()).toBe('storage:backup.remind')
    tab.editorStore.setState({ notice: null })
    tab.rename('B')
    await tab.saveNow()
    expect(tab.notice()).toBeNull()
  })

  it('does not come after an export', async () => {
    const tab = await openTab()
    await tab.storage.saveProject(sample())
    await tab.database.projects.update('home', { revision: 200 })
    await tab.open('home')
    await tab.storage.exportProject(tab.projectStore.getState().project)
    expect((await tab.storage.listProjects())[0]?.backup).toMatchObject({ changes: 0 })
    tab.start()
    tab.rename('A')
    await tab.saveNow()
    expect(tab.notice()).toBeNull()
  })
})
