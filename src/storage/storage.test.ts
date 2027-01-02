import 'fake-indexeddb/auto'
import { samples } from '@fixtures'
import { strToU8, unzipSync, type Zippable, zipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '@/contracts'
import { editorStore, projectStore } from '@/core'
import { contentHash, deleteUnusedAssets, findAssetIds, hasMissingAssets } from './assets'
import { database } from './database'
import { LIMITS, packProject, unpackProject } from './project-file'
import { freeName } from './records'
import { storage } from './service'
import { drawThumbnail } from './thumbnail'

const DAY_MS = 24 * 60 * 60 * 1000
const picture = (content: string) => new Blob([content], { type: 'image/png' })
const withPicture = (project: Project, assetId: string): Project => ({
  ...project,
  customMaterials: [
    { id: 'tiles', name: 'Tiles', assetId, color: '#ffffff', tileSize: 300, glossiness: 0 },
  ],
})

beforeEach(async () => {
  projectStore.load(samples.rectangle())
  await Promise.all([database.projects.clear(), database.assets.clear()])
})

describe('storage', () => {
  it.each(Object.entries(samples))('saves and loads %s unchanged', async (_, create) => {
    const project = create()
    await storage.saveProject(project)
    expect(await storage.loadProject(project.id)).toEqual(project)
  })

  it('refuses a project from a newer version instead of damaging it', async () => {
    const data = { ...samples.rectangle(), formatVersion: 99, future: true }
    await database.projects.put({ id: data.id, name: '', updatedAt: 1, data })
    await expect(storage.loadProject(data.id)).rejects.toMatchObject({ reason: 'newer-version' })
    await expect(storage.saveProject(samples.rectangle())).rejects.toThrow('another tab')
    expect((await database.projects.get(data.id))?.data).toEqual(data)
    expect(await storage.listProjects()).toHaveLength(1)
  })

  it('saves edits by itself, but not in the middle of a drag', async () => {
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

  it('finds a name that is free', () => {
    expect(freeName('Home', [])).toBe('Home')
    expect(freeName('Home', ['Home'])).toBe('Home (2)')
    expect(freeName('Home (2)', ['Home', 'Home (2)'])).toBe('Home (3)')
    expect(freeName('', [''])).toBe('')
  })
})

describe('thumbnails', () => {
  it.each(Object.entries(samples))('draw %s', (name, create) => {
    const drawing = drawThumbnail(create())
    if (name === 'empty') expect(drawing).toBeUndefined()
    else expect(drawing).toMatch(/^<svg .*<path .*<\/svg>$/)
    expect(drawing ?? '').not.toMatch(/NaN|Infinity|undefined/)
  })

  it('are missing for data that cannot be drawn', () => {
    for (const data of [undefined, {}, { levels: [{}] }])
      expect(drawThumbnail(data)).toBeUndefined()
  })
})

describe('assets', () => {
  it('are stored once', async () => {
    const first = await storage.putAsset(new Blob(['same']))
    expect(await storage.putAsset(new Blob(['same']))).toBe(first)
    expect(await database.assets.count()).toBe(1)
    expect(await (await storage.getAsset(first))?.text()).toBe('same')
  })

  it('are found in every text of a project', () => {
    const [a, b] = ['a'.repeat(64), 'b'.repeat(64)]
    expect([
      ...findAssetIds({ x: [{ assetId: a }], text: `photo:${b}`, c: 'c'.repeat(65) }),
    ]).toEqual(expect.arrayContaining([a, b]))
  })

  it('are reported when a project misses one', async () => {
    const id = await storage.putAsset(picture('tiles'))
    const project = withPicture(samples.rectangle(), id)
    expect(await hasMissingAssets(project)).toBe(false)
    await database.assets.clear()
    expect(await hasMissingAssets(project)).toBe(true)
  })

  it('are cleaned up only when nothing can reach them', async () => {
    const put = (content: string) => storage.putAsset(picture(content))
    const [stored, undone, unused] = [await put('stored'), await put('undone'), await put('unused')]
    const model = await storage.putAsset(new Blob(['glTF']))
    await storage.saveProject(withPicture({ ...samples.awkward(), id: 'other' }, stored))
    projectStore.edit('add', (_, project) => {
      project.customMaterials = withPicture(project, undone).customMaterials
    })
    projectStore.undo()

    await deleteUnusedAssets()
    expect(await database.assets.count()).toBe(4)
    await deleteUnusedAssets(Date.now() + 2 * DAY_MS)
    expect((await database.assets.toCollection().primaryKeys()).sort()).toEqual(
      [stored, undone, model].sort(),
    )
    expect(await storage.getAsset(unused)).toBeUndefined()

    projectStore.load(samples.rectangle())
    await deleteUnusedAssets(Date.now() + 2 * DAY_MS)
    expect(await storage.getAsset(undone)).toBeUndefined()
  })
})

describe('.flatspace files', () => {
  /** A valid file with some entries replaced. */
  async function changed(change: (files: Zippable) => void) {
    const id = await contentHash(picture('tiles'))
    const file = await packProject(withPicture(samples.furnished(), id), async () =>
      picture('tiles'),
    )
    const files: Zippable = unzipSync(new Uint8Array(await file.arrayBuffer()))
    change(files)
    return new Blob([zipSync(files) as BlobPart])
  }
  const json = (value: unknown) => strToU8(JSON.stringify(value))
  const reason = (file: Blob, limits = LIMITS) =>
    unpackProject(file, limits).then(
      () => 'accepted',
      (error) => error.reason,
    )

  it.each(Object.entries(samples))('bring back %s as a new project', async (_, create) => {
    const id = await storage.putAsset(picture('tiles'))
    const project = withPicture(create(), id)
    await storage.saveProject(project)
    const file = await storage.exportProject(project)
    await database.assets.clear()
    const imported = await storage.importProject(file)
    expect(imported.id).not.toBe(project.id)
    expect({ ...imported, id: project.id }).toEqual(project)
    const asset = await storage.getAsset(id)
    expect([asset?.type, await asset?.text()]).toEqual(['image/png', 'tiles'])
    expect(await storage.loadProject(project.id)).toEqual(project)
    expect(await database.projects.count()).toBe(2)
  })

  it('can hold a large model', async () => {
    const bytes = new Uint8Array(3_000_000).map((_, i) => (i * i) % 251)
    const id = await contentHash(new Blob([bytes]))
    const file = await packProject(
      withPicture(samples.rectangle(), id),
      async () => new Blob([bytes]),
    )
    const { assets } = await unpackProject(file)
    expect(assets.get(id)?.size).toBe(bytes.length)
  })

  it('accept the file they made', async () => {
    expect(await reason(await changed(() => {}))).toBe('accepted')
  })

  it('refuse other files', async () => {
    expect(await reason(new Blob(['hello']))).toBe('foreign')
    expect(await reason(new Blob([]))).toBe('foreign')
    expect(await reason(new Blob([zipSync({ 'a.txt': strToU8('a') }) as BlobPart]))).toBe('foreign')
    expect(await reason(await changed((files) => (files['manifest.json'] = json({}))))).toBe(
      'foreign',
    )
    expect(await reason(await changed((files) => (files['manifest.json'] = json(null))))).toBe(
      'foreign',
    )
  })

  it('refuse damaged files', async () => {
    const whole = await changed(() => {})
    expect(await reason(whole.slice(0, whole.size / 2))).toBe('damaged')
    const asset = (files: Zippable) =>
      Object.keys(files).find((name) => name.startsWith('assets/'))!
    for (const change of [
      (files: Zippable) => delete files['project.json'],
      (files: Zippable) => (files['project.json'] = json(samples.rectangle())),
      (files: Zippable) => delete files[asset(files)],
      (files: Zippable) => (files[asset(files)] = strToU8('other')),
      (files: Zippable) => (files['manifest.json'] = strToU8('{')),
    ]) {
      expect(await reason(await changed(change))).toBe('damaged')
    }
  })

  const withDocument = async (document: string, manifest = {}) => {
    const data = strToU8(document)
    const about = {
      app: 'flatspace',
      fileVersion: 1,
      projectHash: await contentHash(new Blob([data as BlobPart])),
      assets: {},
      ...manifest,
    }
    return new Blob([zipSync({ 'manifest.json': json(about), 'project.json': data }) as BlobPart])
  }

  it('refuse projects that break the rules, and newer ones', async () => {
    const good = JSON.stringify(samples.rectangle())
    expect(await reason(await withDocument(good))).toBe('accepted')
    expect(await reason(await withDocument('{"formatVersion":1}'))).toBe('damaged')
    expect(await reason(await withDocument(good.replace('{', '{"__proto__":{"a":1},')))).toBe(
      'damaged',
    )
    const newer = JSON.stringify({ ...samples.rectangle(), formatVersion: 99 })
    expect(await reason(await withDocument(newer))).toBe('newer-version')
    expect(await reason(await withDocument(good, { fileVersion: 2 }))).toBe('newer-version')
  })

  it('refuse to unpack too much, also when the sizes in the file are wrong', async () => {
    const bomb = await withDocument(' '.repeat(5_000_000))
    expect(bomb.size).toBeLessThan(20_000)
    expect(await reason(bomb, { ...LIMITS, document: 1_000_000 })).toBe('too-large')
    expect(await reason(bomb, { ...LIMITS, total: 1_000_000 })).toBe('too-large')
    expect(await reason(bomb, { ...LIMITS, entries: 1 })).toBe('too-large')

    const lying = new Uint8Array(await bomb.arrayBuffer())
    const view = new DataView(lying.buffer)
    for (let at = 0; at < lying.length - 46; at++) {
      if (view.getUint32(at, true) !== 0x02014b50) continue
      if (view.getUint32(at + 24, true) === 5_000_000) view.setUint32(at + 24, 1000, true)
    }
    expect(await reason(new Blob([lying]), { ...LIMITS, document: 1_000_000 })).toBe('damaged')
  })

  it('ignore entries with unknown names and paths', async () => {
    const file = await changed((files) => {
      files['../../evil.js'] = strToU8('evil')
      files['assets/../project.json'] = strToU8('evil')
      files['__MACOSX/project.json'] = strToU8('evil')
    })
    const { assets } = await unpackProject(file)
    expect(assets.size).toBe(1)
  })

  it('leave nothing behind when they are refused', async () => {
    await expect(storage.importProject(new Blob(['PK nothing']))).rejects.toThrow()
    expect(await database.projects.count()).toBe(0)
    expect(await database.assets.count()).toBe(0)
  })
})
