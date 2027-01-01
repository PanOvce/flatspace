/**
 * Everything the 3D view needs to know about the flat, as plain data. Each entry stays the same
 * object until its own content changes, so that editing one wall rebuilds only what it touches.
 */
import {
  type Defaults,
  type Id,
  type Level,
  leftNormal,
  type Point,
  type RoomShape,
  type Side,
  type WallShape,
} from '@/contracts'
import { service } from '@/core'
import { casingWidths, hingeOf, type OpeningSpec, openAngle } from './openings'
import { add, along, distance, mix, unit } from './plane'
import { type Board, SKIRTING_HEIGHT, skirtingBoards } from './skirting'

export type FlatWall = {
  shape: WallShape
  /** The side whose finish also covers the wall's ends and the insides of its openings. */
  edge: Side
  /** Lower than the ceiling, so its top is visible. */
  low: boolean
}

export type FlatOpening = {
  spec: OpeningSpec
  /** The first edge on the wall's centre line, and the direction of the wall. */
  at: Point
  direction: Point
  /** How far its door opens, in radians. */
  angle: number
}

/** Floors and ceilings in doorways and over half-height walls, where no room reaches. */
export type FlatGap = {
  target: { kind: 'wall' | 'opening'; id: Id }
  floor?: { outline: Point[]; roomId?: Id }
  ceiling?: { outline: Point[]; height: number; roomId: Id }
  /** Closes the step between two ceilings of different heights. Left and right as seen. */
  steps: { left: Point; right: Point; bottom: number; top: number; roomId: Id }[]
}

export type FlatRoom = Pick<RoomShape, 'outline' | 'holes'> & { height: number }

export type Flat = {
  walls: Record<Id, FlatWall>
  rooms: Record<Id, FlatRoom>
  openings: Record<Id, FlatOpening>
  gaps: Record<Id, FlatGap>
  skirting: Record<Id, { boards: Board[] }>
}

/** The room on each side of a wall. */
function roomFinder(level: Level) {
  const known = new Map<string, Id>()
  for (const [id, room] of Object.entries(level.rooms)) {
    for (const { wallId, side } of room.wallSides) known.set(`${wallId}:${side}`, id)
  }
  return ({ wallId, ends, ...shape }: WallShape, side: Side): Id | undefined => {
    const found = known.get(`${wallId}:${side}`)
    if (found) return found
    // A free-standing wall or room isn't on the outline of the room around it.
    const out = leftNormal(...ends)
    const point = add(mix(...shape[side], 0.5), out, side === 'left' ? 30 : -30)
    return service('geometry').roomAt(level, point)
  }
}

export function describeFlat(level: Level, defaults: Defaults): Flat {
  const roomShapes = service('geometry').roomShapes(level)
  const wallShapes = service('geometry').wallShapes(level, defaults)
  const roomBeside = roomFinder(level)
  const flat: Flat = { walls: {}, rooms: {}, openings: {}, gaps: {}, skirting: {} }
  const ceilingOf = (id: Id | undefined) => (id && level.rooms[id]?.ceilingHeight) || 0

  /** Covers what is open above `top`, up to the ceilings on both sides. */
  const cover = (
    target: FlatGap['target'],
    outline: Point[],
    faces: Record<Side, [Point, Point]>,
    rooms: Record<Side, Id | undefined>,
    top: number,
  ): FlatGap => {
    const high = ceilingOf(rooms.left) >= ceilingOf(rooms.right) ? 'left' : 'right'
    const roomId = rooms[high]
    const height = ceilingOf(roomId)
    const gap: FlatGap = { target, steps: [] }
    if (!roomId || height < top - 1) return gap
    gap.ceiling = { outline, height, roomId }
    const lowSide = high === 'left' ? 'right' : 'left'
    const lowRoom = rooms[lowSide]
    const low = ceilingOf(lowRoom)
    if (lowRoom && low < height - 1) {
      // Seen from inside the gap, looking out over the lower side.
      const [a, b] = faces[lowSide]
      const [left, right] = lowSide === 'left' ? [a, b] : [b, a]
      gap.steps.push({ left, right, bottom: low, top: height, roomId: lowRoom })
    }
    return gap
  }

  /** Wall face that skirting boards leave free. */
  const doorways: [Point, Point][] = []
  const openings = Object.entries(level.openings)
  for (const [wallId, shape] of Object.entries(wallShapes)) {
    const wall = level.walls[wallId]
    if (!wall) continue
    const rooms = { left: roomBeside(shape, 'left'), right: roomBeside(shape, 'right') }
    const ceiling = Math.max(ceilingOf(rooms.left), ceilingOf(rooms.right))
    const low = shape.height < ceiling - 1
    flat.walls[wallId] = {
      shape,
      edge: !rooms.left && rooms.right ? 'right' : 'left',
      low,
    }
    if (low) {
      flat.gaps[`wall:${wallId}`] = cover(
        { kind: 'wall', id: wallId },
        shape.outline,
        shape,
        rooms,
        shape.height,
      )
    }

    const direction = unit(...shape.ends)
    const normal = leftNormal(...shape.ends)
    const half = wall.thickness / 2
    const own = openings
      .filter(([, opening]) => opening.wallId === wallId)
      .sort(([, a], [, b]) => a.offset - b.offset)
    own.forEach(([id, opening], i) => {
      const start = Math.min(shape.length, opening.offset)
      const end = Math.min(shape.length, opening.offset + opening.width)
      const top = Math.min(shape.height, opening.sill + opening.height)
      if (end - start < 1 || top - opening.sill < 1) return
      const before = own[i - 1]?.[1]
      const after = own[i + 1]?.[1]
      const spec: OpeningSpec = {
        kind: opening.kind,
        swing: opening.swing ?? 'left-in',
        width: end - start,
        sill: opening.sill,
        top,
        thickness: wall.thickness,
        room: {
          // Two doors side by side share the wall between them.
          start: before ? (start - before.offset - before.width) / 2 : start,
          end: after ? (after.offset - end) / 2 : shape.length - end,
          above: shape.height - top,
        },
        inside: { left: !!rooms.left, right: !!rooms.right },
      }
      const at = add(shape.ends[0], direction, start)
      const face = (sign: 1 | -1, wider = { start: 0, end: 0 }): [Point, Point] => [
        add(add(at, direction, -wider.start), normal, sign * half),
        add(add(at, direction, spec.width + wider.end), normal, sign * half),
      ]
      const hinge = hingeOf(spec)
      const turn = Math.atan2(-direction.y, direction.x)
      flat.openings[id] = {
        spec,
        at,
        direction,
        angle:
          opening.kind === 'door'
            ? openAngle(
                add(add(at, direction, hinge.x), normal, -hinge.z),
                turn + hinge.closed,
                hinge.sign,
                hinge.length,
                Object.values(wallShapes)
                  .filter((other) => other.wallId !== wallId)
                  .map(({ outline }) => outline),
              )
            : 0,
      }
      const faces = { left: face(1), right: face(-1) }
      const outline = [...faces.left, ...faces.right.toReversed()]
      // No wall is left above an opening as high as the wall itself.
      const gap =
        top >= shape.height - 1 && !low
          ? cover({ kind: 'opening', id }, outline, faces, rooms, top)
          : { target: { kind: 'opening' as const, id }, steps: [] }
      if (opening.sill < 1) gap.floor = { outline, roomId: rooms.left ?? rooms.right }
      if (gap.floor || gap.ceiling) flat.gaps[`opening:${id}`] = gap
      if (opening.sill < SKIRTING_HEIGHT) {
        const wider = opening.kind === 'door' ? casingWidths(spec) : undefined
        doorways.push(face(1, wider), face(-1, wider))
      }
    })
  }

  for (const [id, { outline, holes }] of Object.entries(roomShapes)) {
    const height = ceilingOf(id)
    if (!height) continue
    flat.rooms[id] = { outline, holes, height }
    flat.skirting[id] = { boards: skirtingBoards(outline, holes, doorways) }
  }
  return flat
}

/** Takes the entries of `previous` that are equal to those of `next`, so they keep their identity. */
export function keepUnchanged(previous: Flat | undefined, next: Flat): Flat {
  if (!previous) return next
  const keep = <T>(old: Record<Id, T>, fresh: Record<Id, T>): Record<Id, T> => {
    const merged = Object.fromEntries(
      Object.entries(fresh).map(([id, value]) => {
        const before = old[id]
        const same = before !== undefined && JSON.stringify(before) === JSON.stringify(value)
        return [id, same ? before : value]
      }),
    )
    const ids = Object.keys(merged)
    const same = ids.length === Object.keys(old).length && ids.every((id) => merged[id] === old[id])
    return same ? old : merged
  }
  return {
    walls: keep(previous.walls, next.walls),
    rooms: keep(previous.rooms, next.rooms),
    openings: keep(previous.openings, next.openings),
    gaps: keep(previous.gaps, next.gaps),
    skirting: keep(previous.skirting, next.skirting),
  }
}

let current: { inputs: unknown[]; flat: Flat } | undefined

/** The flat as it is now. Parts that didn't change are the same objects as last time. */
export function flatOf(level: Level, defaults: Defaults): Flat {
  // Items are left out: moving furniture doesn't change the flat.
  const inputs = [level.nodes, level.walls, level.openings, level.rooms, defaults]
  if (!current?.inputs.every((input, i) => input === inputs[i])) {
    current = { inputs, flat: keepUnchanged(current?.flat, describeFlat(level, defaults)) }
  }
  return current.flat
}

/** The opening whose inside was hit, for a point on the edge of a wall. */
export function openingAt(flat: Flat, level: Level, wallId: Id, point: Point, height: number) {
  return Object.entries(flat.openings).find(([id, { at, direction, spec }]) => {
    if (level.openings[id]?.wallId !== wallId) return false
    const position = along(point, at, direction)
    return (
      position > -2 && position < spec.width + 2 && height > spec.sill - 2 && height < spec.top + 2
    )
  })?.[0]
}

/** Number used in the name of a room without one, the same as in the plan. */
export const roomNumber = (level: Level, id: Id) => Object.keys(level.rooms).indexOf(id) + 1

/** The room a point is in, or the nearest one. */
export function nearestRoom(level: Level, point: Point): Id | undefined {
  const { roomAt, roomShapes } = service('geometry')
  const reach = (room: RoomShape) => Math.min(...room.outline.map((p) => distance(p, point)))
  return (
    roomAt(level, point) ??
    Object.values(roomShapes(level)).sort((a, b) => reach(a) - reach(b))[0]?.roomId
  )
}
