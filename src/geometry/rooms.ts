/** Floors of the rooms, and where to write their names. */
import type { Id, Level, Point, RoomShape } from '@/contracts'
import { type Floor, type FloorPlan, floorPlan } from './floor-plan'
import { type Face, sideKey } from './graph'
import { boxOf, contains, distance, eachEdge, project, signedArea } from './vector'

/** The enclosed space a room stands for. */
export function faceOfRoom(plan: FloorPlan, room: Level['rooms'][Id]): Face | undefined {
  for (const side of room.wallSides) {
    const face = plan.faceOf.get(sideKey(side))
    if (face) return face
  }
  return undefined
}

const centres = new WeakMap<Floor, Point>()

export function roomShapes(level: Level): Record<Id, RoomShape> {
  const plan = floorPlan(level)
  const shapes: Record<Id, RoomShape> = {}
  for (const [roomId, room] of Object.entries(level.rooms)) {
    const face = faceOfRoom(plan, room)
    if (!face) continue
    const floor = plan.floorOf(face)
    if (floor.outline.length < 3) continue
    const centre = centres.get(floor) ?? labelPoint(floor)
    centres.set(floor, centre)
    shapes[roomId] = { roomId, ...floor, centre }
  }
  return shapes
}

export const isInRoom = ({ outline, holes }: RoomShape, point: Point) =>
  contains(outline, point) && !holes.some((hole) => contains(hole, point))

function centroid(polygon: Point[]): Point {
  const origin = polygon[0] as Point
  let [x, y, total] = [0, 0, 0]
  eachEdge(polygon, (a, b) => {
    const [ax, ay, bx, by] = [a.x - origin.x, a.y - origin.y, b.x - origin.x, b.y - origin.y]
    const weight = ax * by - ay * bx
    total += weight
    x += (ax + bx) * weight
    y += (ay + by) * weight
  })
  return total
    ? { x: origin.x + x / (3 * total), y: origin.y + y / (3 * total) }
    : { ...origin }
}

/**
 * The middle of the widest spot, so that a label fits: the point farthest from every wall. The
 * centre of mass wins when it is almost as good, which keeps labels of simple rooms in the middle.
 */
function labelPoint({ outline, holes }: Floor): Point {
  const loops = [outline, ...holes]
  const room = (p: Point) => {
    let nearest = Infinity
    for (const loop of loops) {
      eachEdge(loop, (a, b) => {
        nearest = Math.min(nearest, project(p, a, b).distance)
      })
    }
    const inside = contains(outline, p) && !holes.some((hole) => contains(hole, p))
    return inside ? nearest : -nearest
  }
  const box = boxOf(outline)
  const width = box.right - box.left
  const height = box.bottom - box.top
  const size = Math.max(Math.min(width, height), Math.max(width, height) / 16)
  const middle = centroid(outline)
  let best = { point: middle, space: room(middle) }
  const precision = Math.max(size / 50, 5)
  type Cell = { x: number; y: number; half: number; space: number }
  const cell = (x: number, y: number, half: number): Cell => {
    const space = room({ x, y })
    if (space > best.space + precision) best = { point: { x, y }, space }
    return { x, y, half, space }
  }
  let cells: Cell[] = []
  for (let x = box.left + size / 2; x < box.right + size / 2; x += size) {
    for (let y = box.top + size / 2; y < box.bottom + size / 2; y += size) {
      cells.push(cell(x, y, size / 2))
    }
  }
  while (cells.length) {
    cells = cells
      .filter(({ space, half }) => space + half * Math.SQRT2 > best.space + precision)
      .flatMap(({ x, y, half }) => {
        const h = half / 2
        return [cell(x - h, y - h, h), cell(x + h, y - h, h), cell(x - h, y + h, h), cell(x + h, y + h, h)]
      })
  }
  return best.space > 0 ? best.point : anyInside(outline, holes)
}

/** For slivers too thin for the search above. */
function anyInside(outline: Point[], holes: Point[][]): Point {
  let best = { point: outline[0] as Point, gap: 0 }
  eachEdge(outline, (a, b) => {
    const length = distance(a, b)
    if (length < best.gap) return
    for (const gap of [10, 1, 0.1]) {
      const point = {
        x: (a.x + b.x) / 2 + ((b.y - a.y) / length) * gap,
        y: (a.y + b.y) / 2 - ((b.x - a.x) / length) * gap,
      }
      if (contains(outline, point) && !holes.some((hole) => contains(hole, point))) {
        best = { point, gap: length }
        return
      }
    }
  })
  return best.point
}

export const sizeOf = (polygon: Point[]) => Math.abs(signedArea(polygon))
