/**
 * Where a pointer should land. In this order, the first that is close enough wins:
 *
 * 1. a corner
 * 2. a wall, also anywhere inside its thickness
 * 3. a line at 45 or 90 degrees from `from`, or square to the walls there or anywhere else
 * 4. the extension of a wall
 * 5. straight above or beside another corner
 * 6. the grid
 *
 * On a line (2 to 5) the point moves on to where another line crosses it, if that is close too,
 * and otherwise to a round distance. The result depends only on the arguments, never on the
 * previous result, so it can't flicker while the pointer stands still.
 */
import type { Id, Level, Point, SnapOptions, SnapResult } from '@/contracts'
import { add, cross, distance, dot, intersect, project, sub, tidyPoint, unit } from './vector'

const GRID = [100, 50, 10, 5, 1]
/** Helping lines are many, so they have to be closer than the wall or angle one aims for. */
const HELPER_REACH = 0.6
/** Lines that cross at less than about 15 degrees meet too far from where one points. */
const MIN_CROSSING = 0.25
const SAME_DIRECTION = 0.002

type Line = {
  rank: number
  kind: 'wall' | 'angle'
  origin: Point
  direction: Point
  /** Limits along the direction. */
  start: number
  end: number
  reach: number
  wallId?: Id
  /** Where the explaining line starts. Walls need none: they are already there. */
  guide?: Point
}

/** The coarsest round distance that isn't farther away than the snapping distance. */
export const gridStep = (radius: number) =>
  GRID.find((step) => step <= radius * 1.25) ?? (GRID.at(-1) as number)

export function snap(level: Level, point: Point, options: SnapOptions): SnapResult {
  const { radius, from } = options
  const ignored = new Set(options.ignoreNodes)
  if (!(radius > 0) || !Number.isFinite(point.x + point.y)) {
    return { point: { ...point }, kind: 'none', guides: [] }
  }

  let nearest: { id: Id; gap: number } | undefined
  for (const [id, node] of Object.entries(level.nodes)) {
    const gap = distance(node, point)
    if (gap <= (nearest?.gap ?? radius) && !ignored.has(id)) nearest = { id, gap }
  }
  if (nearest) {
    const node = level.nodes[nearest.id] as Point
    return { point: { ...node }, kind: 'node', nodeId: nearest.id, guides: [] }
  }

  const step = gridStep(radius)
  const lines = nearbyLines(level, point, radius, from, ignored)
  const line = lines[0]
  if (!line) {
    const grid = {
      x: Math.round(point.x / step) * step + 0,
      y: Math.round(point.y / step) * step + 0,
    }
    return { point: grid, kind: 'grid', guides: [] }
  }

  let target: Point | undefined
  let second: Line | undefined
  let best = Infinity
  for (const other of lines) {
    if (other === line || Math.abs(cross(line.direction, other.direction)) < MIN_CROSSING) continue
    const meeting = intersect(line.origin, line.direction, other.origin, other.direction)
    if (!meeting || !onLine(line, meeting) || !onLine(other, meeting)) continue
    const gap = distance(meeting, point)
    // A more important line beats a nearer one.
    const score = gap + other.rank * 1e9
    if (gap <= Math.max(radius, line.reach) && score < best) {
      best = score
      target = meeting
      second = other
    }
  }
  if (!target) {
    const along = dot(sub(point, line.origin), line.direction)
    const round = Math.round(along / step) * step
    const inside = (value: number) => value >= line.start && value <= line.end
    const limited = Math.min(Math.max(along, line.start), line.end)
    target = add(line.origin, line.direction, inside(round) ? round : limited)
  }
  const end = tidyPoint(target)
  const guides: [Point, Point][] = []
  for (const used of [line, second]) {
    if (used?.guide && distance(used.guide, end) > 1) guides.push([used.guide, end])
  }
  return { point: end, kind: line.kind, ...(line.wallId && { wallId: line.wallId }), guides }
}

const onLine = (line: Line, point: Point) => {
  const along = dot(sub(point, line.origin), line.direction)
  return along >= line.start - 1e-6 && along <= line.end + 1e-6
}

/** Lines within reach of the point, the most important first, then the nearest. */
function nearbyLines(
  level: Level,
  point: Point,
  radius: number,
  from: Point | undefined,
  ignored: Set<Id>,
): Line[] {
  const found: { line: Line; gap: number }[] = []
  const offer = (line: Line) => {
    const along = dot(sub(point, line.origin), line.direction)
    const gap = distance(
      point,
      add(line.origin, line.direction, Math.min(Math.max(along, line.start), line.end)),
    )
    if (gap > line.reach) return
    const twin = found.findIndex(
      ({ line: other }) =>
        other.rank === line.rank &&
        !line.wallId &&
        Math.abs(cross(other.direction, line.direction)) < SAME_DIRECTION &&
        Math.abs(cross(sub(line.origin, other.origin), other.direction)) < 1,
    )
    if (twin < 0) found.push({ line, gap })
    // Of two reasons for the same line, explain the one closer by.
    else if (guideLength(line, point) < guideLength((found[twin] as { line: Line }).line, point)) {
      found[twin] = { line, gap }
    }
  }

  const walls = Object.entries(level.walls).flatMap(([wallId, wall]) => {
    const a = level.nodes[wall.from]
    const b = level.nodes[wall.to]
    if (!a || !b || ignored.has(wall.from) || ignored.has(wall.to)) return []
    const length = distance(a, b)
    return length > 0 ? [{ wallId, wall, a, b, length, direction: unit(a, b) }] : []
  })
  const helper = radius * HELPER_REACH
  const endless = { start: -Infinity, end: Infinity }

  for (const { wallId, wall, a, b, length, direction } of walls) {
    const reach = Math.max(radius, wall.thickness / 2)
    offer({ rank: 0, kind: 'wall', wallId, origin: a, direction, start: 0, end: length, reach })
    const ahead = { rank: 2, kind: 'angle', start: 0, end: Infinity, reach: helper } as const
    offer({ ...ahead, origin: b, direction, guide: b })
    offer({ ...ahead, origin: a, direction: { x: -direction.x, y: -direction.y }, guide: a })
  }

  if (from && distance(from, point) > 1e-6) {
    const ray = (direction: Point, rank: number, reach: number) => {
      // Point it towards the pointer, so that lengths along it are positive.
      const forward = dot(sub(point, from), direction) >= 0 ? 1 : -1
      const towards = { x: direction.x * forward, y: direction.y * forward }
      offer({
        rank,
        kind: 'angle',
        origin: from,
        direction: towards,
        start: 0,
        end: Infinity,
        reach,
        guide: from,
      })
    }
    const eighths = (base: Point, count: 2 | 4) => {
      const turned = { x: -base.y, y: base.x }
      const all = [base, turned]
      if (count === 4) {
        for (const s of [1, -1]) {
          all.push({
            x: (base.x + turned.x * s) * Math.SQRT1_2,
            y: (base.y + turned.y * s) * Math.SQRT1_2,
          })
        }
      }
      return all
    }
    for (const direction of eighths({ x: 1, y: 0 }, 4)) ray(direction, 1, radius)
    for (const { a, b, direction } of walls) {
      // At 45 degrees only to walls that start here; otherwise there would be lines everywhere.
      const here = project(from, a, b).distance <= 1
      for (const turned of eighths(direction, here ? 4 : 2)) {
        ray(turned, here ? 1 : 1.5, here ? radius : helper)
      }
    }
  }

  for (const [id, node] of Object.entries(level.nodes)) {
    if (ignored.has(id) || (from && distance(node, from) < 1)) continue
    for (const direction of [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ]) {
      offer({
        rank: 3,
        kind: 'angle',
        origin: node,
        direction,
        ...endless,
        reach: helper,
        guide: node,
      })
    }
  }
  return found.sort((p, q) => p.line.rank - q.line.rank || p.gap - q.gap).map(({ line }) => line)
}

const guideLength = ({ guide }: Line, point: Point) => (guide ? distance(guide, point) : 0)
