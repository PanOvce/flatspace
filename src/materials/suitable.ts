/** Which materials are offered first. All others are one click further away. */
import type { Level, Selection } from '@/contracts'
import { registries, service } from '@/core'

const HARD = ['paint', 'wood', 'metal', 'stone']
const SURFACES: Record<string, string[]> = {
  wall: ['paint', 'wallpaper', 'brick', 'tile', 'concrete'],
  floor: ['parquet', 'tile', 'stone', 'concrete', 'carpet'],
  ceiling: ['paint', 'wood', 'concrete'],
  column: ['paint', 'concrete', 'brick', 'stone'],
  opening: ['paint', 'wood', 'metal'],
}
/** Parts of our own furniture, by what they are made of at first. */
const LIKE: Record<string, string[]> = {
  fabric: ['fabric', 'carpet'],
  carpet: ['carpet', 'fabric'],
  stone: ['stone', 'wood', 'tile', 'concrete', 'metal'],
  glass: ['glass', 'paint', 'metal'],
}
/** Ready-made models don't say what their parts are made of. */
const SOFT = ['seat', 'cushions']

/** The chosen part of an item from the catalogue, or its first one. */
export function partOf(selection: Selection | undefined, level: Level) {
  if (selection?.kind !== 'item') return
  const source = level.items[selection.id]?.source
  const parts = source?.kind === 'catalogue' && registries.itemTypes.get(source.typeId)?.parts
  return parts ? (parts.find(({ id }) => id === selection.part) ?? parts[0]) : undefined
}

/** Categories of materials that suit what is selected, the best ones first. */
export function suitableFor(selection: Selection | undefined, level: Level): string[] {
  if (!selection) return HARD
  if (selection.kind === 'room') return SURFACES[selection.surface ?? 'floor'] ?? HARD
  if (selection.kind !== 'item') return SURFACES[selection.kind] ?? HARD
  const source = level.items[selection.id]?.source
  if (source?.kind === 'model') return [...HARD, 'fabric']
  const type = source && registries.itemTypes.get(source.typeId)
  if (!type) return HARD
  const part = partOf(selection, level)?.id ?? ''
  if (SOFT.includes(part)) return LIKE.fabric ?? HARD
  const start = service('catalogue').createItem(type.id).parts[part]
  const category =
    start?.kind === 'replace' ? registries.materials.get(start.use.materialId)?.category : undefined
  return LIKE[category ?? ''] ?? HARD
}
