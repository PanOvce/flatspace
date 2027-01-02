/** Where a new item goes: a free spot in the room the user is working in. */
import {
  type Id,
  type Item,
  type Level,
  leftNormal,
  type Mount,
  type PlacementRequest,
  type PlacementResult,
  type Point,
  type Project,
  type RoomShape,
  toDegrees,
  toRadians,
} from '@/contracts'
import { activeLevel, editorStore, newId, projectStore, registries, select, service } from '@/core'

const STEP = 300
const MAX_TRIES = 150
/** Small things are put on top of furniture between these heights. */
const TABLE_HEIGHT = { from: 300, to: 1200 }

const planOf = ({ position }: Pick<Item, 'position'>): Point => ({
  x: position.x,
  y: position.z,
})
const typeOf = ({ source }: Item) =>
  source.kind === 'catalogue' ? registries.itemTypes.get(source.typeId) : undefined

/** What the item is attached to counts more than its type: a box can hang on a wall. */
function mountOf(item: Item): Mount {
  const attached = item.attachedTo?.kind
  return attached === 'item' ? 'surface' : (attached ?? typeOf(item)?.mount ?? 'floor')
}

/** The selected room, the room of the selected item, or the largest one. */
function targetRoom(level: Level): RoomShape | undefined {
  const geometry = service('geometry')
  const shapes = geometry.roomShapes(level)
  const [selected] = editorStore.getState().selection
  const item = selected?.kind === 'item' ? level.items[selected.id] : undefined
  const id = selected?.kind === 'room' ? selected.id : item && geometry.roomAt(level, planOf(item))
  return (
    (id === undefined ? undefined : shapes[id]) ??
    Object.values(shapes).sort((a, b) => b.area - a.area)[0]
  )
}

type Try = Pick<PlacementRequest, 'point' | 'over'> & { rotationY?: number }

/** Points in the room, from its middle outwards. */
function pointsIn(level: Level, { roomId, outline, centre }: RoomShape): Point[] {
  const xs = outline.map((p) => p.x)
  const ys = outline.map((p) => p.y)
  const points: Point[] = []
  const steps = (from: number, to: number, middle: number) => {
    const first = Math.ceil((from - middle) / STEP)
    return Array.from(
      { length: Math.max(0, Math.floor((to - middle) / STEP) - first + 1) },
      (_, i) => middle + (first + i) * STEP,
    )
  }
  for (const x of steps(Math.min(...xs), Math.max(...xs), centre.x)) {
    for (const y of steps(Math.min(...ys), Math.max(...ys), centre.y)) points.push({ x, y })
  }
  const far = (p: Point) => Math.hypot(p.x - centre.x, p.y - centre.y)
  return points
    .sort((a, b) => far(a) - far(b))
    .filter((point) => service('geometry').roomAt(level, point) === roomId)
    .slice(0, MAX_TRIES)
}

/** Along the walls of the room, longest wall first, starting from the middle of each. */
function pointsOnWalls({ level, defaults }: Scope, room: RoomShape): Try[] {
  const shapes = service('geometry').wallShapes(level, defaults)
  return (level.rooms[room.roomId]?.wallSides ?? [])
    .flatMap(({ wallId, side }) => {
      const shape = shapes[wallId]
      if (!shape) return []
      const [a, b] = shape[side]
      const normal = leftNormal(shape.ends[0], shape.ends[1])
      const sign = side === 'left' ? 1 : -1
      return {
        a,
        b,
        length: Math.hypot(b.x - a.x, b.y - a.y),
        wallId,
        rotationY: toDegrees(Math.atan2(sign * normal.x, sign * normal.y)),
      }
    })
    .sort((p, q) => q.length - p.length)
    .flatMap(({ a, b, wallId, rotationY }) =>
      [0.5, 0.3, 0.7, 0.15, 0.85].map((f) => ({
        // Height 0 leaves the height to the placement rules.
        point: { x: a.x + (b.x - a.x) * f, y: 0, z: a.y + (b.y - a.y) * f },
        over: { kind: 'wall' as const, id: wallId },
        rotationY,
      })),
    )
}

/** On the selected piece of furniture, or what the selected thing stands on, or any table. */
function pointsOnTables(level: Level, room: RoomShape, size: Item['size']): Try[] {
  const [selected] = editorStore.getState().selection
  const chosen = selected?.kind === 'item' ? level.items[selected.id] : undefined
  const carrier = chosen?.attachedTo?.kind === 'item' ? chosen.attachedTo.itemId : selected?.id
  return Object.entries(level.items)
    .filter(([id, item]) => {
      const top = item.position.y + item.size.y
      const fits = item.size.x >= size.x && item.size.z >= size.z
      const flat = ['catalogue.table', 'catalogue.chest', 'catalogue.placeholder']
      return (
        fits &&
        mountOf(item) === 'floor' &&
        flat.includes(typeOf(item)?.id ?? '') &&
        top >= TABLE_HEIGHT.from &&
        top <= TABLE_HEIGHT.to &&
        (id === carrier || service('geometry').roomAt(level, planOf(item)) === room.roomId)
      )
    })
    .sort(([a], [b]) => Number(b === carrier) - Number(a === carrier))
    .flatMap(([id, item]) => {
      const angle = toRadians(item.rotationY)
      const spots = [0, -1, 1, -2, 2].flatMap((column) =>
        [0, -1, 1].map((row) => [column * (size.x + 20), row * (size.z + 20)] as const),
      )
      return spots
        .filter(
          ([x, z]) =>
            Math.abs(x) + size.x / 2 <= item.size.x / 2 &&
            Math.abs(z) + size.z / 2 <= item.size.z / 2,
        )
        .map(([x, z]) => ({
          point: {
            x: item.position.x + x * Math.cos(angle) + z * Math.sin(angle),
            y: item.position.y + item.size.y,
            z: item.position.z - x * Math.sin(angle) + z * Math.cos(angle),
          },
          over: { kind: 'item' as const, id },
          rotationY: item.rotationY,
        }))
    })
}

type Scope = { level: Level; defaults: Project['defaults'] }

function candidates(scope: Scope, { size }: Item, mount: Mount): Try[] {
  const room = targetRoom(scope.level)
  if (!room) return [{ point: { x: 0, y: 0, z: 0 } }]
  if (mount === 'wall') return pointsOnWalls(scope, room)
  const y = mount === 'ceiling' ? (scope.level.rooms[room.roomId]?.ceilingHeight ?? 0) : 0
  const inRoom = pointsIn(scope.level, room).map((point) => ({
    point: { x: point.x, y, z: point.y },
    over: { kind: 'room' as const, id: room.roomId },
  }))
  return mount === 'surface' ? [...pointsOnTables(scope.level, room, size), ...inRoom] : inRoom
}

/** The first candidate that is allowed and free, otherwise the first that is allowed. */
function bestSpot(scope: Scope, item: Item, mount: Mount, tries: Try[]) {
  let allowed: PlacementResult | undefined
  for (const attempt of tries) {
    const result = service('placement').place({
      ...scope,
      size: item.size,
      mount,
      ...attempt,
      rotationY: attempt.rotationY ?? item.rotationY,
    })
    if (!result.valid) continue
    if (!result.overlaps.length) return result
    allowed ??= result
  }
  return allowed
}

function insert(label: string, item: Item, spot: PlacementResult): Id {
  const id = newId()
  const { position, rotationY, attachedTo } = spot
  projectStore.edit(label, (level) => {
    level.items[id] = { ...item, position, rotationY, ...(attachedTo && { attachedTo }) }
  })
  select({ kind: 'item', id })
  return id
}

const scopeNow = (): Scope => {
  const { project } = projectStore.getState()
  return { level: activeLevel(project), defaults: project.defaults }
}

/** Puts a new item into the flat. Says so and changes nothing if there is no place for it. */
export function addItem(typeId: string): Id | undefined {
  const type = registries.itemTypes.get(typeId)
  if (!type) return
  const scope = scopeNow()
  const item = service('catalogue').createItem(typeId)
  const spot = bestSpot(scope, item, type.mount, candidates(scope, item, type.mount))
  if (spot) return insert('catalogue:edits.add', item, spot)
  editorStore.setState({
    notice: type.mount === 'wall' ? 'catalogue:noWall' : 'catalogue:noSpace',
  })
}

/** A copy beside the original, on the same wall or table if there is one. */
export function duplicateItem(id: Id): Id | undefined {
  const scope = scopeNow()
  const original = scope.level.items[id]
  if (!original) return
  const { attachedTo, groupId: _, locked: __, ...item } = original
  const mount = mountOf(original)
  const over =
    attachedTo?.kind === 'wall'
      ? { kind: 'wall' as const, id: attachedTo.wallId }
      : attachedTo?.kind === 'item'
        ? { kind: 'item' as const, id: attachedTo.itemId }
        : undefined
  const angle = toRadians(item.rotationY)
  const { x: width, y: height, z: depth } = item.size
  const beside: Try[] = [
    [width + 50, 0],
    [-width - 50, 0],
    [0, depth + 50],
    [0, -depth - 50],
  ].map(([x = 0, z = 0]) => ({
    point: {
      x: item.position.x + x * Math.cos(angle) + z * Math.sin(angle),
      y: item.position.y + (mount === 'wall' ? height / 2 : 0),
      z: item.position.z - x * Math.sin(angle) + z * Math.cos(angle),
    },
    ...(over && { over }),
  }))
  const spot = bestSpot(scope, item, mount, [...beside, ...candidates(scope, item, mount)])
  if (spot) return insert('catalogue:edits.duplicate', item, spot)
  editorStore.setState({ notice: 'catalogue:noSpace' })
}
