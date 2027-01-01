/** Snapping for the measuring tape: to what people measure between, not to centre lines. */
import type { Level, Point, RoomShape, WallShape } from '@/contracts'
import { cross, distance, dot, nearestOnSegment, rectangle, sub } from './math'

type Edge = readonly [Point, Point]

const edgesOf = (outline: readonly Point[]): Edge[] =>
  outline.map((point, i) => [point, outline[(i + 1) % outline.length] as Point])

/** Edges worth measuring to: walls, columns and items. */
export function measurableEdges(level: Level, rooms: RoomShape[], walls: WallShape[]): Edge[] {
  return [
    ...rooms.flatMap(({ outline, holes }) => [outline, ...holes].flatMap(edgesOf)),
    ...walls.flatMap(({ left, right }) => [left, right]),
    ...Object.values(level.columns).flatMap(({ position, size, rotation }) =>
      edgesOf(rectangle(position, size.x, size.z, rotation)),
    ),
    ...Object.values(level.items).flatMap(({ position, size, rotationY }) =>
      edgesOf(rectangle({ x: position.x, y: position.z }, size.x, size.z, rotationY)),
    ),
  ]
}

const nearestOf = (point: Point, candidates: Point[], radius: number) =>
  candidates
    .filter((candidate) => distance(point, candidate) <= radius)
    .sort((a, b) => distance(point, a) - distance(point, b))[0]

/** Where a straight line through `from` meets an edge. */
function meeting(from: Point, direction: Point, [a, b]: Edge): Point | undefined {
  const edge = sub(b, a)
  const denominator = cross(direction, edge)
  if (Math.abs(denominator) < 1e-6) return undefined
  const along = cross(sub(a, from), direction) / denominator
  if (along < -1e-6 || along > 1 + 1e-6) return undefined
  return { x: a.x + edge.x * along, y: a.y + edge.y * along }
}

/**
 * Corners first, then straight across from the start, then the nearest edge. `straight` keeps the
 * tape on multiples of 45 degrees.
 */
export function snapTape(
  edges: Edge[],
  point: Point,
  radius: number,
  from?: Point,
  straight = false,
): Point {
  let target = point
  let direction: Point | undefined
  if (from && distance(from, point) > radius) {
    const angle = Math.atan2(point.y - from.y, point.x - from.x)
    const step = straight ? Math.PI / 4 : Math.PI / 2
    const turn = Math.round(angle / step) * step
    const wanted = { x: Math.round(Math.cos(turn) * 1e9) / 1e9, y: Math.round(Math.sin(turn) * 1e9) / 1e9 }
    const along = dot(sub(point, from), wanted)
    const ahead = { x: from.x + wanted.x * along, y: from.y + wanted.y * along }
    if (straight || distance(ahead, point) <= radius) {
      direction = wanted
      target = ahead
    }
  }
  if (!straight) {
    const corner = nearestOf(
      point,
      edges.flatMap(([a, b]) => [a, b]),
      radius,
    )
    if (corner) return corner
  }
  if (from && direction) {
    const hits = edges.flatMap((edge) => meeting(from, direction, edge) ?? [])
    return nearestOf(target, hits, radius) ?? target
  }
  const onEdges = edges.map(([a, b]) => nearestOnSegment(point, a, b).nearest)
  return nearestOf(point, onEdges, radius) ?? target
}

