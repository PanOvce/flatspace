/** STAND-IN (package H): flat colours only. */
import { type Material, MeshStandardMaterial } from 'three'
import type { MaterialsService, MaterialUse } from '@/contracts'
import { PAINT, projectStore, registries } from '@/core'

const cache = new Map<string, Material>()
const tinted = new WeakMap<Material, Map<string, Material>>()

function definition(id: string) {
  const own = projectStore.getState().project.customMaterials.find((m) => m.id === id)
  return own ?? registries.materials.get(id) ?? registries.materials.get(PAINT)
}

export const forSurface: MaterialsService['forSurface'] = (use: MaterialUse) => {
  const source = definition(use.materialId)
  const color = use.tint ?? source?.color ?? '#cccccc'
  const roughness = 1 - (use.glossiness ?? source?.glossiness ?? 0)
  const key = `${color}:${roughness}`
  const found = cache.get(key) ?? new MeshStandardMaterial({ color, roughness })
  cache.set(key, found)
  return found
}

export const forPart: MaterialsService['forPart'] = (finish, original) => {
  if (finish?.kind === 'replace') return forSurface(finish.use)
  const base = original ?? forSurface({ materialId: PAINT })
  if (!finish) return base
  const variants = tinted.get(base) ?? new Map<string, Material>()
  tinted.set(base, variants)
  const found = variants.get(finish.color)
  if (found) return found
  const copy = base.clone()
  if (copy instanceof MeshStandardMaterial) copy.color.set(finish.color)
  variants.set(finish.color, copy)
  return copy
}
