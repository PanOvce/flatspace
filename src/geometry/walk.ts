/**
 * Walking: a circle that slides along everything solid.
 *
 * The way is cut into steps of at most half a radius, so nothing can be jumped over. After each
 * step the circle is moved to the nearest place where it touches nothing it just ran into.
 */
import type { GeometryService, Id, Level, Point } from '@/contracts'
import { floorPlan } from './floor-plan'
import type { WallEnds } from './joints'
import {
  add,
  type Box,
  boxOf,
  contains,
  distance,
  eachEdge,
  leftOf,
  project,
  unit,
} from './vector'

type Options = Parameters<GeometryService['walk']>[3]
type Solid = { outline: Point[]; box: Box; isWall: boolean }

/** Thresholds and kerbs up to this height are stepped over. Half-height walls are not. */
const STEP_HEIGHT = 200
/** Openings lower than this can't be walked through. */
const HEADROOM = 1500
const MAX_STEPS = 5000
/** Closer than this to the full radius is rounding, not someone standing in a wall. */
const SLACK = 1
const PRECISION = 1e-4

const cache = new WeakMap<
  Level['walls'],
  { nodes: Level['nodes']; openings: Level['openings']; doors: string; solids: Solid[] }
>()

function wallSolids(level: Level, openDoors: Record<Id, boolean>): Solid[] {
  const passable = Object.entries(level.openings).filter(
    ([id, { kind, sill, height }]) =>
      (kind === 'opening' || (kind === 'door' && openDoors[id])) &&
      sill <= STEP_HEIGHT &&
      sill + height >= HEADROOM,
  )
  const doors = passable.map(([id]) => id).join()
  const found = cache.get(level.walls)
  if (found?.nodes === level.nodes && found.openings === level.openings && found.doors === doors) {
    return found.solids
  }
  const solids: Solid[] = []
  for (const [wallId, ends] of floorPlan(level).ends) {
    if ((level.walls[wallId]?.height ?? Infinity) <= STEP_HEIGHT) continue
    const gaps = passable
      .filter(([, opening]) => opening.wallId === wallId)
      .map(([, { offset, width }]) => [offset, offset + width] as const)
      .sort((a, b) => a[0] - b[0])
    let start = 0
    for (const [from, to] of gaps) {
      if (from > start) solids.push(solid(piece(ends, start, from), true))
      start = Math.max(start, to)
    }
    if (start < ends.length) solids.push(solid(piece(ends, start, ends.length), true))
  }
  cache.set(level.walls, { nodes: level.nodes, openings: level.openings, doors, solids })
  return solids
}

const solid = (outline: Point[], isWall: boolean): Solid => ({
  outline,
  box: boxOf(outline),
  isWall,
})

/** The wall from above between two positions, with its joints where it reaches its ends. */
function piece({ from, to, length, left, right, clear }: WallEnds, start: number, end: number) {
  const direction = unit(from, to)
  const normal = leftOf(direction)
  const half = Math.abs((left[0].x - from.x) * normal.x + (left[0].y - from.y) * normal.y)
  const at = (along: number, side: number) =>
    add(add(from, direction, Math.min(Math.max(along, clear[0]), clear[1])), normal, side * half)
  const first = start <= 0 ? [right[0], from, left[0]] : [at(start, -1), at(start, 1)]
  const last = end >= length ? [left[1], to, right[1]] : [at(end, 1), at(end, -1)]
  return [...first, ...last]
}

/** The nearest point of an outline. */
function touch(outline: Point[], point: Point): { gap: number; nearest: Point } {
  let best = { gap: Infinity, nearest: point }
  eachEdge(outline, (a, b) => {
    const hit = project(point, a, b)
    if (hit.distance < best.gap) best = { gap: hit.distance, nearest: hit.nearest }
  })
  return best
}

export const walk: GeometryService['walk'] = (level, from, to, options) => {
  const way = distance(from, to)
  if (!Number.isFinite(way) || way === 0) return { ...from }
  const radius = Math.max(options.radius, 1)
  const steps = Math.min(Math.ceil(way / Math.min(radius / 2, 100)), MAX_STEPS)
  const size = Math.min(way / steps, radius / 2)
  const move = add({ x: 0, y: 0 }, unit(from, to), size)
  const solids = nearby(level, from, way + radius + SLACK, options)
  if (!solids.length) return { ...to }
  let here = from
  let bumped = false
  for (let i = 0; i < steps; i++) {
    const next = step(here, move, radius, solids)
    bumped ||= next.bumped
    // The direction never changes, so someone who is stuck stays stuck.
    if (distance(next.point, here) < PRECISION) break
    here = next.point
  }
  return bumped || steps === MAX_STEPS ? here : { ...to }
}

function nearby(level: Level, { x, y }: Point, reach: number, { openDoors, obstacles }: Options) {
  return [
    ...wallSolids(level, openDoors),
    ...(obstacles ?? []).filter((o) => o.length > 2).map((outline) => solid(outline, false)),
  ].filter(
    ({ box }) =>
      box.left <= x + reach &&
      box.right >= x - reach &&
      box.top <= y + reach &&
      box.bottom >= y - reach,
  )
}

function step(here: Point, move: Point, radius: number, solids: Solid[]) {
  const target = add(here, move)
  const close = solids.flatMap((s) => {
    const reach = radius * 1.5 + SLACK
    const { box } = s
    if (
      here.x < box.left - reach ||
      here.x > box.right + reach ||
      here.y < box.top - reach ||
      here.y > box.bottom + reach
    ) {
      return []
    }
    return [{ ...s, ...touch(s.outline, here), around: contains(s.outline, here) }]
  })
  // Someone inside a wall or under furniture, which can happen after an edit, may walk out in any
  // direction. Someone who only stands too close may move, but not closer.
  const inWall = close.some((s) => s.around && s.isWall)
  const limits = close
    .filter((s) => !s.around && !(inWall && s.isWall && s.gap < radius - SLACK))
    .map(({ outline, gap }) => ({
      outline,
      radius: gap < radius - SLACK ? gap : radius,
    }))

  for (const part of [1, 0.5, 0.25]) {
    const goal = add(here, move, part)
    const point = resolve(goal, limits)
    // Being pushed farther than one walked means being squeezed out of a narrow spot.
    if (point && distance(point, here) <= distance(goal, here) + SLACK) {
      return { point, bumped: part < 1 || distance(point, target) > PRECISION }
    }
  }
  return { point: here, bumped: true }
}

type Plane = { at: Point; normal: Point }

/** The place nearest to `goal` where the circle touches nothing. */
function resolve(goal: Point, limits: { outline: Point[]; radius: number }[]): Point | undefined {
  const planes: Plane[] = []
  let point = goal
  for (let round = 0; round < 12; round++) {
    let clear = true
    for (const { outline, radius } of limits) {
      const { gap, nearest } = touch(outline, point)
      if (contains(outline, point)) return undefined
      if (gap >= radius - PRECISION) continue
      if (gap < 1e-9) return undefined
      clear = false
      const normal = unit(nearest, point)
      planes.push({ at: add(nearest, normal, radius), normal })
    }
    if (clear) return point
    const next = nearestFree(goal, planes)
    if (!next) return undefined
    point = next
  }
  return undefined
}

/** The nearest point in front of all planes: on none of them, on one, or where two meet. */
function nearestFree(goal: Point, planes: Plane[]): Point | undefined {
  const depth = (p: Point, { at, normal }: Plane) =>
    (p.x - at.x) * normal.x + (p.y - at.y) * normal.y
  const isFree = (p: Point) => planes.every((plane) => depth(p, plane) >= -PRECISION / 2)
  if (isFree(goal)) return goal
  let best: Point | undefined
  const offer = (p: Point) => {
    if (isFree(p) && (!best || distance(p, goal) < distance(best, goal))) best = p
  }
  planes.forEach((plane, i) => {
    offer(add(goal, plane.normal, -depth(goal, plane)))
    for (const other of planes.slice(0, i)) {
      const turn = plane.normal.x * other.normal.y - plane.normal.y * other.normal.x
      if (Math.abs(turn) < 1e-6) continue
      const along = depth(plane.at, other) / -turn
      offer(add(plane.at, { x: -plane.normal.y, y: plane.normal.x }, along))
    }
  })
  return best
}

/** Exported for tests: how far a point is from everything solid, negative inside. */
export function clearance(level: Level, point: Point, openDoors: Record<Id, boolean> = {}): number {
  let least = Infinity
  for (const { outline } of wallSolids(level, openDoors)) {
    const { gap } = touch(outline, point)
    least = Math.min(least, contains(outline, point) ? -gap : gap)
  }
  return least
}
