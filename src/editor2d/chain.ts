/**
 * Walls that are drawn one after another. A typed length is what a tape measure shows: from face to
 * face on the inside. Which side is inside, and how much the corners take away, is known only once
 * the next wall is there, so `layOut` then moves the corners that were drawn before.
 */
import type { Id, Level, Point, Wall } from '@/contracts'
import { add, cross, distance, dot, nearestOnSegment, sub, tidy, unit } from './math'

/** `inside` is the typed length of the wall that ends here. */
export type Corner = { point: Point; nodeId?: Id; inside?: number }

/** Joints that reach further than this, in half thicknesses, are cut off by geometry too. */
const LONGEST_JOINT = 5
const FULL = 2 * Math.PI
const back = (p: Point): Point => ({ x: -p.x, y: -p.y })

/** Counter-clockwise on the plan from one direction to another. */
function turnTo(from: Point, to: Point) {
  const angle = Math.atan2(from.y, from.x) - Math.atan2(to.y, to.x)
  return angle > 1e-6 ? angle : angle + FULL
}

type Arm = { direction: Point; half: number }

/** How much a wall with its end at a joint loses on one side. Negative in an outer corner. */
function lost(direction: Point, half: number, left: boolean, arms: Arm[]): number {
  const gap = (arm: Arm) =>
    left ? turnTo(direction, arm.direction) : turnTo(arm.direction, direction)
  const [next] = [...arms].sort((a, b) => gap(a) - gap(b))
  if (!next) return 0
  const angle = gap(next)
  if (Math.abs(Math.sin(angle)) < 0.01) return 0
  const by = (next.half + half * Math.cos(angle)) / Math.sin(angle)
  return Math.abs(by) > LONGEST_JOINT * Math.max(half, next.half) ? 0 : by
}

/** Recognizes the walls that were drawn from each of these corners to the next. */
function drawnBy(corners: Corner[]) {
  const pairs = new Set(
    corners.slice(1).flatMap(({ nodeId }, i) => {
      const before = corners[i]?.nodeId
      return [`${before} ${nodeId}`, `${nodeId} ${before}`]
    }),
  )
  return ({ from, to }: Wall) => pairs.has(`${from} ${to}`)
}

/** Walls that meet at a point or pass through it, without the ones that are being drawn. */
function armsAt(level: Level, point: Point, corners: Corner[]): Arm[] {
  const isDrawn = drawnBy(corners)
  return Object.values(level.walls).flatMap((wall): Arm[] => {
    const [from, to] = [level.nodes[wall.from], level.nodes[wall.to]]
    if (!from || !to || isDrawn(wall)) return []
    if (nearestOnSegment(point, from, to).distance > 1) return []
    const half = wall.thickness / 2
    const along = unit(from, to)
    return [
      ...(distance(point, to) > 1 ? [{ direction: along, half }] : []),
      ...(distance(point, from) > 1 ? [{ direction: back(along), half }] : []),
    ]
  })
}

/** Whether the inside is on the left of someone walking along the corners. */
function insideIsLeft(points: Point[], closed: boolean, start: Arm[]): boolean {
  const at = (i: number) => points[i] as Point
  if (closed) {
    const area = points.slice(1).reduce((sum, p, i) => sum + cross(at(i), p), 0)
    return area < 0
  }
  // The side to which the walls turn first.
  for (let i = 2; i < points.length; i++) {
    const turn = cross(unit(at(i - 2), at(i - 1)), unit(at(i - 1), at(i)))
    if (Math.abs(turn) > 0.01) return turn < 0
  }
  // One straight wall from an existing corner: the side where that corner is.
  const along = unit(at(0), at(1))
  const isCorner = (left: boolean) =>
    start.some((arm) => {
      const gap = left ? turnTo(along, arm.direction) : turnTo(arm.direction, along)
      return gap < Math.PI - 0.01
    })
  return isCorner(true) || !isCorner(false)
}

export type Layout = {
  points: Point[]
  /** Inside length of the last wall. */
  inside: number
}

/**
 * Where all corners go, so that every wall with a typed length gets it on the inside. Walls keep
 * their directions; walls without a typed length get longer or shorter where others move. The
 * first corner never moves, and with `fixed` the last one doesn't either.
 */
export function layOut(level: Level, corners: Corner[], half: number, fixed: boolean): Layout {
  const first = corners[0]
  const last = corners.at(-1)
  if (!first || !last || corners.length < 2) {
    return { points: corners.map(({ point }) => point), inside: 0 }
  }
  const closed = corners.length > 3 && distance(first.point, last.point) < 1
  let points = corners.map(({ point }) => point)
  const count = points.length - 1
  const startArms = armsAt(level, first.point, corners)
  const endArms = fixed && !closed ? armsAt(level, last.point, corners) : []
  const left = insideIsLeft(points, closed, startArms)
  /** Both joints of wall `i`, which ends at corner `i`. */
  const joints = (i: number, way: (i: number) => Point) => {
    const before: Arm[] = i > 1 ? [{ direction: back(way(i - 1)), half }] : [...startArms]
    const after: Arm[] = i < count ? [{ direction: way(i + 1), half }] : [...endArms]
    if (closed && i === 1) before.push({ direction: back(way(count)), half })
    if (closed && i === count) after.push({ direction: way(1), half }, ...startArms)
    return lost(way(i), half, left, before) + lost(back(way(i)), half, !left, after)
  }
  const drawn = points
  const drawnWays = drawn.slice(1).map((p, i) => unit(drawn[i] as Point, p))
  let wayOf = (i: number) => drawnWays[i - 1] as Point
  // The last wall can turn a little when it has to end at a fixed corner.
  for (let round = 0; round < 3; round++) {
    const next: Point[] = [first.point]
    let shift: Point = { x: 0, y: 0 }
    for (let i = 1; i <= count; i++) {
      const { point, inside } = corners[i] as Corner
      if (i === count && fixed) {
        next.push(point)
        break
      }
      const along = drawnWays[i - 1] as Point
      const start = next[i - 1] as Point
      const end =
        inside === undefined
          ? add(add(point, shift), along, -dot(shift, along))
          : add(start, along, inside + joints(i, wayOf))
      next.push(end)
      shift = sub(end, point)
    }
    points = next
    const turned = unit(points[count - 1] as Point, points[count] as Point)
    wayOf = (i) => (i === count ? turned : (drawnWays[i - 1] as Point))
  }
  const long = distance(points[count - 1] as Point, points[count] as Point)
  return { points: points.map(tidy), inside: Math.max(0, long - joints(count, wayOf)) }
}

/** Where a typed wall would end exactly on a wall or corner that is already there. */
export function landing(
  level: Level,
  corners: Corner[],
  half: number,
): { corner: Corner; wallId?: Id } | undefined {
  const last = corners.at(-1)
  const before = corners.at(-2)
  if (!last || !before || last.inside === undefined) return undefined
  const length = last.inside
  const along = unit(before.point, last.point)
  const { points } = layOut(level, corners, half, false)
  const start = points.at(-2) as Point
  const isDrawn = drawnBy(corners)
  const options: { corner: Corner; wallId?: Id }[] = []
  const first = corners[0]
  if (first?.nodeId && corners.length > 3) {
    options.push({ corner: { point: first.point, nodeId: first.nodeId } })
  }
  for (const [wallId, wall] of Object.entries(level.walls)) {
    const [from, to] = [level.nodes[wall.from], level.nodes[wall.to]]
    if (!from || !to || isDrawn(wall)) continue
    const direction = unit(from, to)
    const across = cross(along, direction)
    if (Math.abs(across) < 0.05) continue
    const hit = tidy(add(start, along, cross(sub(from, start), direction) / across))
    if (nearestOnSegment(hit, from, to).distance > 1) continue
    const nodeId = [wall.from, wall.to].find((id) => distance(level.nodes[id] as Point, hit) < 1)
    options.push({
      corner: nodeId ? { point: level.nodes[nodeId] as Point, nodeId } : { point: hit },
      wallId,
    })
  }
  return options.find(({ corner }) => {
    const there = layOut(level, [...corners.slice(0, -1), corner], half, true)
    const way = unit(there.points.at(-2) as Point, corner.point)
    return Math.abs(there.inside - length) <= 1 && dot(way, along) > 0.999
  })
}
