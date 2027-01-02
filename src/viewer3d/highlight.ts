/** Lines round what is selected. Lines, not a tint, so that its colours stay visible. */
import {
  type Defaults,
  type Level,
  leftNormal,
  type Point,
  planToWorld,
  type Selection,
  type Side,
  toRadians,
  type Vec3,
} from '@/contracts'
import { service } from '@/core'
import type { Flat } from './flat'
import { add, edges } from './plane'

type Line = [x: number, y: number, z: number]
/** Every two points make one line, in metres. */
export type Lines = Line[]

/** Space between the lines and the surface, so that they don't flicker. */
const OFF = 8
/** The same, in front of the skirting boards. */
const CLEAR = 20

/** An upright block over four corners of the plan. */
function block(corners: Point[], bottom: number, top: number): Lines {
  return edges(corners).flatMap(([a, b]) => [
    planToWorld(a, bottom),
    planToWorld(b, bottom),
    planToWorld(a, top),
    planToWorld(b, top),
    planToWorld(a, bottom),
    planToWorld(a, top),
  ])
}

/** The room is on the left of its outline. */
const loop = (points: Point[], height: number): Lines =>
  edges(points).flatMap(([a, b]) => {
    const normal = leftNormal(a, b)
    return [a, b].map((p) => planToWorld(add(p, normal, CLEAR), height))
  })

/** Four corners round `centre`, turned like `rotation.y`. */
function corners(centre: Point, width: number, depth: number, turn: number): Point[] {
  const [x, y] = [width / 2 + OFF, depth / 2 + OFF]
  return [
    [-x, -y],
    [-x, y],
    [x, y],
    [x, -y],
  ].map(([u = 0, v = 0]) => ({
    x: centre.x + u * Math.cos(turn) + v * Math.sin(turn),
    y: centre.y - u * Math.sin(turn) + v * Math.cos(turn),
  }))
}

const boxLines = (position: Vec3, size: Vec3, rotation: number) =>
  block(
    corners({ x: position.x, y: position.z }, size.x, size.z, toRadians(rotation)),
    position.y + OFF / 2,
    position.y + size.y + OFF,
  )

export function highlightLines(
  selection: Selection,
  level: Level,
  defaults: Defaults,
  flat: Flat,
): Lines {
  const { id } = selection
  if (selection.kind === 'wall') {
    const shape = service('geometry').wallShapes(level, defaults)[id]
    if (!shape) return []
    const normal = leftNormal(...shape.ends)
    const face = (side: Side) =>
      shape[side].map((p) => add(p, normal, side === 'left' ? CLEAR : -CLEAR)) as [Point, Point]
    if (!selection.side) {
      return block([...face('left'), ...face('right').toReversed()], OFF, shape.height - OFF)
    }
    const [a, b] = face(selection.side)
    return block([a, b], OFF, shape.height - OFF)
  }
  if (selection.kind === 'room') {
    const room = flat.rooms[id]
    if (!room) return []
    const height = selection.surface === 'ceiling' ? room.height - OFF : OFF
    return [room.outline, ...room.holes].flatMap((points) => loop(points, height))
  }
  if (selection.kind === 'opening') {
    const opening = flat.openings[id]
    if (!opening) return []
    const { at, direction, spec } = opening
    return block(
      corners(
        add(at, direction, spec.width / 2),
        spec.width,
        spec.thickness + 24,
        Math.atan2(-direction.y, direction.x),
      ),
      spec.sill + OFF,
      spec.top,
    )
  }
  if (selection.kind === 'column') {
    const column = level.columns[id]
    if (!column) return []
    const { position, size, rotation } = column
    return boxLines({ x: position.x, y: 0, z: position.y }, size, rotation)
  }
  const item = level.items[id]
  return item ? boxLines(item.position, item.size, item.rotationY) : []
}
