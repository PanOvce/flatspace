import Dexie from 'dexie'
import type { Object3D } from 'three'
import type { ModelInfo, ModelsService } from '@/contracts'
import { activeLevel, projectStore, service } from '@/core'
import type { Draft } from './glb'
import { t } from './translate'

const db = new Dexie('flatspace-models')
db.version(1).stores({ models: 'assetId' })
const library = db.table<ModelInfo, string>('models')
const pending = new WeakMap<Blob, ReturnType<typeof read>>()
async function read(file: Blob) {
  return (await import('./glb')).decode(file)
}
export function preview(file: Blob) {
  const task = pending.get(file) ?? read(file)
  pending.set(file, task)
  return task
}
export function warnings(info: Draft) {
  const longest = Math.max(...Object.values(info.size))
  const result: string[] = []
  if (longest < 50 || longest > 10000) result.push(t('units'))
  if (info.triangles > 100000) result.push(t('heavy', info.triangles))
  return result
}
const loaded = new Map<string, Promise<Object3D>>()
async function load(id: string) {
  const file = await service('storage').getAsset(id)
  if (!file) throw new Error(t('missing'))
  return (await (await import('./glb')).decode(file, true)).root
}
/** Keeps loaded models for quick changes between plan and 3D, but not those of a closed project. */
export const forgetUnused = () =>
  projectStore.subscribe(({ project }, { project: before }) => {
    if (project.id === before.id) return
    const used = new Set(
      Object.values(activeLevel(project).items).map(({ source }) =>
        source.kind === 'model' ? source.assetId : '',
      ),
    )
    for (const id of loaded.keys()) if (!used.has(id)) loaded.delete(id)
  })

export const models: ModelsService = {
  async inspect(file) {
    const { info } = await preview(file)
    return { info: structuredClone(info), warnings: warnings(info) }
  },
  async add(file, info) {
    const { data, info: original, resized } = await preview(file)
    if (
      !info.name.trim() ||
      !Number.isFinite(info.frontRotation) ||
      Object.values(info.size).some((v) => !Number.isFinite(v) || v <= 0)
    )
      throw new Error(t('invalid'))
    const encoded = (await import('./glb')).encode(data, info, resized)
    if (encoded.size > 256 * 1024 * 1024) throw new Error(t('large'))
    const assetId = await service('storage').putAsset(encoded)
    const record = { ...info, assetId, parts: original.parts, triangles: original.triangles }
    await library.put(record)
    return record
  },
  list: () => library.orderBy('assetId').sortBy('name'),
  async remove(id) {
    await library.delete(id)
    loaded.delete(id)
  },
  load(id) {
    const found = loaded.get(id)
    if (found) return found
    const task = load(id).catch((error) => {
      loaded.delete(id)
      throw error
    })
    loaded.set(id, task)
    return task
  },
}
