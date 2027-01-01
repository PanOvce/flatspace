/** STAND-IN (package A): joins walls at corners and junctions, cuts openings. */
import {
  type Defaults,
  type Id,
  type Level,
  leftNormal,
  type Point,
  type WallBlock,
  type WallShape,
} from '@/contracts'
import { add, distance, intersect, unit } from './vector'

type Corner = { left: Point; right: Point }
type Arm = { wallId: Id; away: boolean; node: Point; direction: Point; half: number }

/** Longest corner point, in wall thicknesses. Very sharp corners are cut off. */
const MITRE_LIMIT = 4

/** The two face ends of every wall at every node, keyed `wallId:from` and `wallId:to`. */
function corners(level: Level): Map<string, Corner> {
  const arms = new Map<Id, Arm[]>()
  for (const [wallId, wall] of Object.entries(level.walls)) {
    const from = level.nodes[wall.from]
    const to = level.nodes[wall.to]
    if (!from || !to) continue
    const half = wall.thickness / 2
    const push = (nodeId: Id, arm: Arm) => arms.set(nodeId, [...(arms.get(nodeId) ?? []), arm])
    push(wall.from, { wallId, away: true, node: from, direction: unit(from, to), half })
    push(wall.to, { wallId, away: false, node: to, direction: unit(to, from), half })
  }
  const result = new Map<string, Corner>()
  for (const group of arms.values()) {
    // Counter-clockwise on the plan, looking out from the node.
    group.sort(
      (a, b) => Math.atan2(b.direction.y, b.direction.x) - Math.atan2(a.direction.y, a.direction.x),
    )
    group.forEach((arm, i) => {
      const next = group[(i + 1) % group.length] as Arm
      const previous = group[(i + group.length - 1) % group.length] as Arm
      const left = meet(arm, 1, next)
      const right = meet(arm, -1, previous)
      result.set(
        `${arm.wallId}:${arm.away ? 'from' : 'to'}`,
        arm.away ? { left, right } : { left: right, right: left },
      )
    })
  }
  return result
}

/** Where the left (1) or right (-1) face of an arm meets the facing face of its neighbour. */
function meet(arm: Arm, sign: 1 | -1, neighbour: Arm): Point {
  const origin = { x: 0, y: 0 }
  const own = add(arm.node, leftNormal(origin, arm.direction), sign * arm.half)
  if (neighbour === arm) return own
  const other = add(neighbour.node, leftNormal(origin, neighbour.direction), -sign * neighbour.half)
  const point = intersect(own, arm.direction, other, neighbour.direction)
  const limit = MITRE_LIMIT * 2 * Math.max(arm.half, neighbour.half)
  return point && distance(point, arm.node) < limit ? point : own
}

function wallHeights(level: Level, defaults: Defaults): Record<Id, number> {
  const heights: Record<Id, number> = {}
  for (const room of Object.values(level.rooms)) {
    for (const { wallId } of room.wallSides) {
      heights[wallId] = Math.max(heights[wallId] ?? 0, room.ceilingHeight)
    }
  }
  for (const [id, wall] of Object.entries(level.walls)) {
    heights[id] = wall.height ?? heights[id] ?? defaults.wallHeight
  }
  return heights
}

function cutOpenings(level: Level, wallId: Id, length: number, height: number): WallBlock[] {
  const openings = Object.values(level.openings)
    .filter((opening) => opening.wallId === wallId)
    .sort((a, b) => a.offset - b.offset)
  const blocks: WallBlock[] = []
  let position = 0
  for (const opening of openings) {
    const start = Math.max(position, opening.offset)
    const end = Math.min(length, opening.offset + opening.width)
    if (end <= start) continue
    const top = opening.sill + opening.height
    if (start > position) blocks.push({ start: position, end: start, bottom: 0, top: height })
    if (opening.sill > 0) {
      blocks.push({ start, end, bottom: 0, top: Math.min(opening.sill, height) })
    }
    if (top < height) blocks.push({ start, end, bottom: top, top: height })
    position = end
  }
  if (position < length) blocks.push({ start: position, end: length, bottom: 0, top: height })
  return blocks
}

export function wallShapes(level: Level, defaults: Defaults): Record<Id, WallShape> {
  const joined = corners(level)
  const heights = wallHeights(level, defaults)
  const shapes: Record<Id, WallShape> = {}
  for (const [wallId, wall] of Object.entries(level.walls)) {
    const from = level.nodes[wall.from]
    const to = level.nodes[wall.to]
    const start = joined.get(`${wallId}:from`)
    const end = joined.get(`${wallId}:to`)
    const height = heights[wallId]
    if (!from || !to || !start || !end || !height) continue
    const length = distance(from, to)
    shapes[wallId] = {
      wallId,
      length,
      height,
      left: [start.left, end.left],
      right: [start.right, end.right],
      ends: [from, to],
      outline: [start.left, end.left, to, end.right, start.right, from],
      blocks: cutOpenings(level, wallId, length, height),
    }
  }
  return shapes
}
