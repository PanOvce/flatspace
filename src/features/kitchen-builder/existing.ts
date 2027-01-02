/** Kitchens that stand in the flat already: what they were built from, and how to exchange them. */
import type { Defaults, Id, Item, KitchenRequest, Level, PartFinish } from '@/contracts'
import { toDegrees } from '@/contracts'
import { newId, service } from '@/core'
import type { Found, Run } from './draft'

const PREFIX = 'kitchen.'
/** What kind of piece it is. Undefined for anything that isn't part of a kitchen. */
export const kindOf = ({ source }: Item) =>
  source.kind === 'catalogue' && source.typeId.startsWith(PREFIX)
    ? source.typeId.slice(PREFIX.length)
    : undefined
/** A tall pantry can be added to the group, but the builder doesn't make one. */
const isBuilt = (item: Item) => !['tall', undefined].includes(kindOf(item))

export const piecesOf = ({ items }: Level, groupId: Id) =>
  Object.entries(items).filter(([, item]) => item.groupId === groupId && isBuilt(item))

export function withoutKitchen(level: Level, groupId: Id): Level {
  const gone = new Set(piecesOf(level, groupId).map(([id]) => id))
  const items = Object.entries(level.items).filter(
    ([id, { attachedTo }]) =>
      !gone.has(id) && !(attachedTo?.kind === 'item' && gone.has(attachedTo.itemId)),
  )
  return { ...level, items: Object.fromEntries(items) }
}

const APPLIANCES: KitchenRequest['appliances'] = ['sink', 'hob', 'oven', 'fridge']
/** Pieces stand exactly at their wall, apart from rounding. */
const NEAR = 1

/** What the builder has to be told to build this kitchen again. Undefined if it was taken apart. */
export function recognise(level: Level, defaults: Defaults, groupId: Id): Found | undefined {
  const pieces = piecesOf(level, groupId).map(([, item]) => item)
  const plinths = pieces.filter((item) => kindOf(item) === 'plinth')
  const shapes = service('geometry').wallShapes(level, defaults)
  for (const [roomId, room] of Object.entries(level.rooms)) {
    const left = new Set(plinths)
    const runs: (Run & { from: Id; to: Id; length: number })[] = []
    for (const { wallId, side } of room.wallSides) {
      const wall = level.walls[wallId]
      const shape = shapes[wallId]
      if (!wall || !shape) continue
      const right = side === 'right'
      const [a, b] = right ? shape.ends : [shape.ends[1], shape.ends[0]]
      const { length } = shape
      const [dx, dy] = [(b.x - a.x) / length, (b.y - a.y) / length]
      const turn = toDegrees(Math.atan2(-dy, dx))
      const ends = [...left].flatMap((item) => {
        const [x, y] = [item.position.x - a.x, item.position.z - a.y]
        const along = x * dx + y * dy
        const gap = y * dx - x * dy - (wall.thickness + item.size.z) / 2
        const turned = Math.abs(((((item.rotationY - turn) % 360) + 540) % 360) - 180)
        if (Math.abs(gap) > NEAR || turned > 0.1 || along < 0 || along > length) return []
        left.delete(item)
        return [along - item.size.x / 2, along + item.size.x / 2]
      })
      if (!ends.length) continue
      runs.push({
        wallId,
        side,
        start: Math.max(0, Math.floor(Math.min(...ends) + 0.01)),
        end: Math.min(length, Math.ceil(Math.max(...ends) - 0.01)),
        from: right ? wall.from : wall.to,
        to: right ? wall.to : wall.from,
        length,
      })
    }
    let [first, second] = runs
    if (!first || left.size || runs.length > 2) continue
    if (second) {
      if (first.to !== second.from) [first, second] = [second, first]
      if (first.to !== second.from) continue
      // Both have to reach the corner.
      first.end = first.length
      second.start = 0
    }
    const run = ({ wallId, side, start, end }: Run): Run => ({ wallId, side, start, end })
    const kinds = new Set(pieces.map(kindOf))
    return {
      roomId,
      first: run(first),
      ...(second && { second: run(second) }),
      corner: !!second,
      upper: kinds.has('wall'),
      appliances: APPLIANCES.filter((kind) => kinds.has(kind)),
    }
  }
  return undefined
}

const same = (a: Item, b: Item) =>
  kindOf(a) === kindOf(b) &&
  (['x', 'y', 'z'] as const).every(
    (axis) =>
      Math.abs(a.position[axis] - b.position[axis]) < NEAR &&
      Math.abs(a.size[axis] - b.size[axis]) < NEAR,
  ) &&
  Math.abs(a.rotationY - b.rotationY) < 0.1

/** Exchanges the pieces. Those that stay where they are keep everything, the others the colours. */
export function exchange(level: Level, groupId: Id, next: Item[]) {
  const before = piecesOf(level, groupId).map(([id, item]) => ({ id, item: plain(item) }))
  const finishOf = (kind: string | undefined, part: string): PartFinish | undefined =>
    (
      before.find(({ item }) => kindOf(item) === kind && item.parts[part]) ??
      before.find(({ item }) => item.parts[part])
    )?.item.parts[part]
  const kept = new Set<Id>()
  const added: [Id, Item][] = []
  for (const item of next) {
    const old = before.find((entry) => !kept.has(entry.id) && same(entry.item, item))
    if (old) {
      kept.add(old.id)
      continue
    }
    const parts = Object.entries(item.parts).map(([part, own]) => [
      part,
      finishOf(kindOf(item), part) ?? own,
    ])
    added.push([newId(), { ...item, groupId, parts: Object.fromEntries(parts) }])
  }
  for (const { id } of before) if (!kept.has(id)) delete level.items[id]
  for (const [id, item] of added) level.items[id] = item
}
const plain = (item: Item): Item => JSON.parse(JSON.stringify(item))
