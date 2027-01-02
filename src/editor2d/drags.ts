/**
 * What each kind of drag changes. Everything is calculated from the level as it was when the drag
 * began, like the store's gestures.
 */
import type {
  Defaults,
  Id,
  Item,
  Level,
  PlacementResult,
  PlanPointerEvent,
  Point,
  Selection,
} from '@/contracts'
import { registries, service } from '@/core'
import { standAgainstWalls } from './columns'
import { snapping } from './current'
import { add, distance, dot, nearestOnSegment, rectangle, roundTo, sub, unit } from './math'
import { findSpot } from './openings'
import { SNAP_PIXELS } from './plan-view'
import { lineNormal, type Moves, moveCorners, shiftLine, straightLine, wallsAt } from './walls'

export type DragStep = {
  recipe: (draft: Level) => void
  guides?: [Point, Point][]
  clearances?: PlacementResult['clearances']
  overlaps?: Id[]
}
export type Drag = {
  label: string
  items?: Id[]
  /** Undefined where the thing can't go: it then stays where it was. */
  step(event: PlanPointerEvent): DragStep | undefined
}
type Start = { level: Level; defaults: Defaults; point: Point }

/** How far the pointer may leave a wall before an opening stops looking for another one. */
const REACH_PIXELS = 20

/** A corner snaps like a new one, and also lines up with the corners it is joined to. */
export function dragCorner({ level }: Start, nodeId: Id): Drag {
  const neighbours = wallsAt(level, nodeId).flatMap((id) => {
    const wall = level.walls[id]
    const other = wall && level.nodes[wall.from === nodeId ? wall.to : wall.from]
    return other ? [other] : []
  })
  return {
    label: 'editor2d:edits.moveCorner',
    step(event) {
      const moveTo = (point: Point, guides: [Point, Point][] = []) => ({
        recipe: (draft: Level) => moveCorners(draft, { [nodeId]: point }),
        guides,
      })
      if (event.alt) return moveTo(event.point)
      const radius = SNAP_PIXELS * event.mmPerPixel
      const snap = service('geometry').snap(level, event.point, { radius, ignoreNodes: [nodeId] })
      if (snap.kind === 'node' || snap.kind === 'wall') return moveTo(snap.point, snap.guides)
      const near = (axis: 'x' | 'y') =>
        neighbours
          .filter((p) => Math.abs(p[axis] - event.point[axis]) <= radius)
          .sort(
            (a, b) => Math.abs(a[axis] - event.point[axis]) - Math.abs(b[axis] - event.point[axis]),
          )[0]
      const [sameX, sameY] = [near('x'), near('y')]
      if (!sameX && !sameY) return moveTo(snap.point, snap.guides)
      const point = { x: sameX?.x ?? snap.point.x, y: sameY?.y ?? snap.point.y }
      const guides = [sameX, sameY].flatMap((p): [Point, Point][] => (p ? [[p, point]] : []))
      return moveTo(point, guides)
    },
  }
}

/** A wall moves sideways, with all pieces in the same straight line. */
export function dragWall({ level, point: start }: Start, wallId: Id): Drag {
  const line = straightLine(level, wallId)
  const normal = lineNormal(level, line)
  const origin = level.nodes[line.nodes[0] ?? ''] ?? start
  const others = Object.entries(level.nodes).filter(([id]) => !line.nodes.includes(id))
  const axis = Math.abs(normal.x) > 0.9999 ? 'x' : Math.abs(normal.y) > 0.9999 ? 'y' : undefined
  return {
    label: 'editor2d:edits.moveWall',
    step(event) {
      let by = dot(sub(event.point, start), normal)
      const guides: [Point, Point][] = []
      const snap = snapping(event)
      if (snap) {
        const [aligned] = others
          .map(([, node]) => ({ node, by: dot(sub(node, origin), normal) }))
          .filter((other) => Math.abs(other.by - by) <= snap.radius)
          .sort((a, b) => Math.abs(a.by - by) - Math.abs(b.by - by))
        if (aligned) {
          by = aligned.by
          guides.push([aligned.node, add(origin, normal, by)])
        } else if (axis) {
          // Onto the grid, not in steps from a position that may be off it.
          const target = roundTo(origin[axis] + normal[axis] * by, snap.step)
          by = (target - origin[axis]) * Math.sign(normal[axis])
        } else by = roundTo(by, snap.step)
      }
      const moves = shiftLine(level, line, by)
      return { recipe: (draft) => moveCorners(draft, moves), guides }
    },
  }
}

export function dragOpening({ level, defaults, point: start }: Start, id: Id): Drag | undefined {
  const opening = level.openings[id]
  const shapes = service('geometry').wallShapes(level, defaults)
  const shape = opening && shapes[opening.wallId]
  if (!shape) return undefined
  const grab = nearestOnSegment(start, ...shape.ends).along - opening.offset - opening.width / 2
  return {
    label: 'editor2d:edits.moveOpening',
    step(event) {
      const spot = findSpot(level, shapes, {
        point: event.point,
        width: opening.width,
        reach: REACH_PIXELS * event.mmPerPixel,
        grab,
        exceptId: id,
        fallbackWall: opening.wallId,
        snap: snapping(event),
      })
      const height = spot && shapes[spot.wallId]?.height
      // A window doesn't fit on a wall lower than itself.
      if (!spot || !height || (spot.wallId !== opening.wallId && height <= opening.sill + 100)) {
        return undefined
      }
      return {
        recipe(draft) {
          const target = draft.openings[id]
          if (!target) return
          target.wallId = spot.wallId
          target.offset = spot.offset
          if (spot.wallId !== opening.wallId) {
            target.height = Math.min(opening.height, height - opening.sill)
          }
        },
      }
    },
  }
}

export function dragColumn({ level, defaults, point: start }: Start, id: Id): Drag | undefined {
  const column = level.columns[id]
  if (!column) return undefined
  const shapes = service('geometry').wallShapes(level, defaults)
  return {
    label: 'editor2d:edits.moveColumn',
    step(event) {
      const wanted = add(column.position, sub(event.point, start))
      const snap = snapping(event)
      let position = wanted
      if (snap) {
        position = standAgainstWalls(shapes, wanted, column.size, column.rotation, snap.radius)
        if (position === wanted) {
          position = { x: roundTo(wanted.x, snap.step), y: roundTo(wanted.y, snap.step) }
        }
      }
      return {
        recipe(draft) {
          const target = draft.columns[id]
          if (target) target.position = position
        },
      }
    },
  }
}

function placeItem(start: Start, itemId: Id, item: Item, by: Point, over: Selection | undefined) {
  const { source, size, rotationY, position } = item
  const type = source.kind === 'catalogue' ? registries.itemTypes.get(source.typeId) : undefined
  return service('placement').place({
    level: start.level,
    defaults: start.defaults,
    itemId,
    size,
    mount:
      type?.mount ??
      (source.kind === 'model' ? source.mount : undefined) ??
      (item.attachedTo ? mountOf[item.attachedTo.kind] : 'floor'),
    rotationY,
    point: { x: position.x + by.x, y: 0, z: position.z + by.y },
    ...(over &&
      (over.kind === 'wall' || over.kind === 'item' || over.kind === 'room') && {
        over: { kind: over.kind, id: over.id },
      }),
  })
}
/** Older imports have only their current attachment to go by. */
const mountOf = { wall: 'wall', ceiling: 'ceiling', item: 'surface' } as const

/**
 * Several things at once, or an item. The grabbed item goes through `placement`; the rest keeps its
 * distance to it. Things that follow something else that moves are left to follow it.
 */
export function dragSelection(start: Start, selection: Selection[], lead: Selection): Drag {
  const { level } = start
  const ids = (kind: Selection['kind']) =>
    new Set(selection.filter((entry) => entry.kind === kind).map(({ id }) => id))
  const walls = ids('wall')
  const nodes = new Set(
    [...walls].flatMap((id) => {
      const wall = level.walls[id]
      return wall ? [wall.from, wall.to] : []
    }),
  )
  const chosen = ids('item')
  const groups = new Set([...chosen].flatMap((id) => level.items[id]?.groupId ?? []))
  const together = (id: Id) => chosen.has(id) || groups.has(level.items[id]?.groupId ?? '')
  const follows = ({ attachedTo }: Item) =>
    (attachedTo?.kind === 'item' && together(attachedTo.itemId)) ||
    (attachedTo?.kind === 'wall' && walls.has(attachedTo.wallId))
  const items = Object.keys(level.items).filter((id) => {
    const item = level.items[id]
    return item && together(id) && !item.locked && (id === lead.id || !follows(item))
  })
  const leadItem = lead.kind === 'item' ? level.items[lead.id] : undefined
  return {
    label: 'editor2d:edits.move',
    items,
    step(event) {
      let by = sub(event.point, start.point)
      const placed = leadItem && placeItem(start, lead.id, leadItem, by, event.target)
      if (placed && !placed.valid) return undefined
      if (placed && leadItem) {
        by = {
          x: placed.position.x - leadItem.position.x,
          y: placed.position.z - leadItem.position.z,
        }
      } else {
        const snap = snapping(event)
        if (snap) by = { x: roundTo(by.x, snap.step), y: roundTo(by.y, snap.step) }
      }
      const turn = placed && leadItem ? placed.rotationY - leadItem.rotationY : 0
      const moves: Moves = {}
      for (const id of nodes) {
        const node = level.nodes[id]
        if (node) moves[id] = add(node, by)
      }
      return {
        clearances: placed?.clearances,
        overlaps: placed?.overlaps.filter((id) => !items.includes(id)),
        recipe(draft) {
          for (const id of ids('column')) {
            const column = draft.columns[id]
            if (column) column.position = add(column.position, by)
          }
          for (const id of items) {
            const item = draft.items[id]
            if (!item) continue
            if (id === lead.id && placed) {
              item.position = placed.position
              item.rotationY = placed.rotationY
              if (placed.attachedTo) item.attachedTo = placed.attachedTo
              else delete item.attachedTo
              continue
            }
            const pivot = leadItem?.position ?? item.position
            const angle = (-turn * Math.PI) / 180
            const [x, z] = [item.position.x - pivot.x, item.position.z - pivot.z]
            item.position.x = pivot.x + by.x + x * Math.cos(angle) - z * Math.sin(angle)
            item.position.z = pivot.z + by.y + x * Math.sin(angle) + z * Math.cos(angle)
            item.rotationY += turn
            if (item.attachedTo && item.attachedTo.kind !== 'ceiling') delete item.attachedTo
          }
          moveCorners(draft, moves)
        },
      }
    },
  }
}

/** The corner at a point, if one is near enough. */
export function cornerNear(level: Level, point: Point, radius: number): Id | undefined {
  let best: { id: Id; gap: number } | undefined
  for (const [id, node] of Object.entries(level.nodes)) {
    const gap = distance(node, point)
    if (gap <= radius && (!best || gap < best.gap)) best = { id, gap }
  }
  return best?.id
}

/** Everything that lies completely inside a box, except rooms. */
export function insideBox(start: Start, [a, b]: [Point, Point]): Selection[] {
  const { level, defaults } = start
  const [left, right] = [Math.min(a.x, b.x), Math.max(a.x, b.x)]
  const [top, bottom] = [Math.min(a.y, b.y), Math.max(a.y, b.y)]
  const inside = (points: Point[]) =>
    points.every(({ x, y }) => x >= left && x <= right && y >= top && y <= bottom)
  const shapes = service('geometry').wallShapes(level, defaults)
  const found: Selection[] = []
  for (const { wallId, ends } of Object.values(shapes)) {
    if (inside(ends)) found.push({ kind: 'wall', id: wallId })
  }
  for (const [id, { wallId, offset, width }] of Object.entries(level.openings)) {
    const ends = shapes[wallId]?.ends
    if (!ends) continue
    const direction = unit(...ends)
    // A door that comes along with its wall needs no selection of its own.
    if (inside(ends)) continue
    if (inside([add(ends[0], direction, offset), add(ends[0], direction, offset + width)])) {
      found.push({ kind: 'opening', id })
    }
  }
  for (const [id, { position, size, rotation }] of Object.entries(level.columns)) {
    if (inside(rectangle(position, size.x, size.z, rotation))) found.push({ kind: 'column', id })
  }
  for (const [id, { position, size, rotationY }] of Object.entries(level.items)) {
    if (inside(rectangle({ x: position.x, y: position.z }, size.x, size.z, rotationY))) {
      found.push({ kind: 'item', id })
    }
  }
  return found
}
