/** Makes detected walls agree with the ones already drawn, which are rarely in exactly the same place. */
import type { Level, Point, SuggestedWall } from '@/contracts'

type Line = Pick<SuggestedWall, 'from' | 'to' | 'thickness'>

/** Sine of the angle below which two walls count as parallel, about 5 degrees. */
const PARALLEL = 0.09

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const mix = (a: Point, b: Point, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})
/** Twice the area between two directions, divided by their lengths: the sine of the angle. */
function sine(a: Line, b: Line) {
  const [ax, ay] = [a.to.x - a.from.x, a.to.y - a.from.y]
  const [bx, by] = [b.to.x - b.from.x, b.to.y - b.from.y]
  return (ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1)
}
/** Two walls touch when their centre lines are nearer than this. */
const reach = (a: Line, b: Line) => (a.thickness + b.thickness) / 2

export function drawnLines({ walls, nodes }: Level): Line[] {
  return Object.values(walls).flatMap(({ from, to, thickness }) => {
    const [a, b] = [nodes[from], nodes[to]]
    return a && b ? [{ from: a, to: b, thickness }] : []
  })
}

function distanceTo(point: Point, { from, to }: Line) {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const t = ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy || 1)
  return apart(point, mix(from, to, Math.min(1, Math.max(0, t))))
}

/** True when walls that are already there run along the whole wall. */
export function isDrawn(wall: Line, lines: Line[]) {
  const beside = lines.filter((line) => Math.abs(sine(wall, line)) < PARALLEL)
  return [0, 0.25, 0.5, 0.75, 1].every((t) =>
    beside.some((line) => distanceTo(mix(wall.from, wall.to, t), line) <= reach(wall, line)),
  )
}

/** Where an end belongs: on the wall it touches, or else on that wall's corner. */
function joined(wall: Line, end: Point, lines: Line[]): Point {
  let best: { point: Point; distance: number } | undefined
  const offer = (point: Point, line: Line) => {
    const distance = apart(end, point)
    if (distance <= reach(wall, line) && distance < (best?.distance ?? Infinity))
      best = { point, distance }
  }
  for (const line of lines) {
    const turn = sine(wall, line)
    if (Math.abs(turn) < PARALLEL) continue
    const start = { ...wall, to: line.from }
    const t =
      (-sine(wall, start) * apart(wall.from, line.from)) / (turn * apart(line.from, line.to))
    if (t >= 0 && t <= 1) offer(mix(line.from, line.to, t), line)
  }
  if (!best)
    for (const line of lines) for (const corner of [line.from, line.to]) offer(corner, line)
  return best ? { x: best.point.x, y: best.point.y } : end
}

/** Moves the ends onto the walls they touch, because a room only closes at the centre lines. */
export function join<T extends Line>(walls: T[], lines: Line[]): T[] {
  const attach = (wall: T, others: Line[]): T => {
    const from = joined(wall, wall.from, others)
    const to = joined(wall, wall.to, others)
    // A wall shorter than its thickness would collapse into one corner.
    return apart(from, to) > 1 ? { ...wall, from, to } : wall
  }
  const moved = walls.map((wall) => attach(wall, lines))
  // The ones that moved can have left others behind that ended on them.
  for (const [i, wall] of moved.entries()) moved[i] = attach(wall, moved.toSpliced(i, 1))
  return moved
}
