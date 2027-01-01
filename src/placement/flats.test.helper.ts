/** Helpers for the tests of this folder. Not part of the app: `.test.` in the name says so. */
import { samples } from '@fixtures'
import type { Item, Level, PlacementRequest, Project, Vec3 } from '@/contracts'
import { activeLevel, createProjectStore, paintedPart, registries, service } from '@/core'

/** The same numbers in every run. */
export function randomNumbers(seed: number) {
  let state = seed
  const next = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    between: (low: number, high: number) => low + next() * (high - low),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T,
    chance: (share: number) => next() < share,
  }
}

export const size = (x: number, y: number, z: number): Vec3 => ({ x, y, z })

export const box = (position: Vec3, itemSize: Vec3, more: Partial<Item> = {}): Item => ({
  source: { kind: 'catalogue', typeId: 'catalogue.placeholder' },
  position,
  size: itemSize,
  rotationY: 0,
  parts: { body: paintedPart('#b9c4c9') },
  ...more,
})

/** Types that the real catalogue has too, but that these tests shouldn't depend on. */
export function addTestTypes() {
  const base = registries.itemTypes.get('catalogue.placeholder')
  if (!base) throw new Error('Load the modules first')
  registries.itemTypes.add({ ...base, id: 'test.rug', solid: false })
  registries.itemTypes.add({ ...base, id: 'test.lamp', mount: 'ceiling' })
}

export const ofType = (typeId: string): Partial<Item> => ({ source: { kind: 'catalogue', typeId } })

/** A sample flat, with other items when given. */
export function flat(name: keyof typeof samples, items?: Level['items']) {
  const project: Project = samples[name]()
  const level = activeLevel(project)
  if (items) level.items = items
  const put = (request: Partial<PlacementRequest> & Pick<PlacementRequest, 'point'>) =>
    service('placement').place({
      level,
      defaults: project.defaults,
      size: size(1000, 750, 600),
      mount: 'floor',
      rotationY: 0,
      ...request,
    })
  return { project, level, put }
}

/** A flat that can be edited, with all normalizers of the app. */
export function editable(name: keyof typeof samples, items?: Level['items']) {
  const { project } = flat(name, items)
  const store = createProjectStore(project)
  return {
    store,
    edit: (recipe: (level: Level, project: Project) => void) => store.edit('test', recipe),
    level: () => activeLevel(store.getState().project),
    item: (id: string) => activeLevel(store.getState().project).items[id] as Item,
  }
}
