/** Flat shapes: turned rectangles, whether they overlap, and how far they can slide. */
import { type Point, toDegrees, toRadians, type Vec3 } from '@/contracts'

/** Deeper than this counts as overlapping. Things that only touch don't. */
export const TOUCH = 0.5

export const add = (a: Point, b: Point, scale = 1): Point => ({
  x: a.x + b.x * scale,
  y: a.y + b.y * scale,
})
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const clamp = (value: number, low: number, high: number) =>
  low > high ? (low + high) / 2 : Math.min(Math.max(value, low), high)
export const planOf = (v: Vec3): Point => ({ x: v.x, y: v.z })

/** Hides rounding errors: a thousandth of a millimetre, or of a degree. Never gives -0. */
export const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0

/** An item's own axes on the plan: `right` is its +x, `front` its +z. */
export function axes(rotationY: number): { right: Point; front: Point } {
  const angle = toRadians(rotationY)
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  return { right: { x: cos, y: -sin }, front: { x: sin, y: cos } }
}

/** The rotation that makes an item's front face this way. */
export const facing = (direction: Point) => toDegrees(Math.atan2(direction.x, direction.y))

/** From -180 (not included) to 180. */
export const turn = (degrees: number) => {
  const rest = ((degrees % 360) + 360) % 360
  return rest > 180 ? rest - 360 : rest
}
/** Whether two rotations are the same, give or take `tolerance` degrees. */
export const sameTurn = (a: number, b: number, tolerance = 1e-3) =>
  Math.abs(turn(a - b)) <= tolerance

/** Anything that takes up space: a convex outline between two heights. */
export type Body = { outline: Point[]; bottom: number; top: number }

export function footprint(centre: Point, size: Vec3, rotationY: number): Point[] {
  const { right, front } = axes(rotationY)
  const corner = (x: number, z: number) =>
    add(add(centre, right, (x * size.x) / 2), front, (z * size.z) / 2)
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
}

export const bodyOf = (position: Vec3, size: Vec3, rotationY: number): Body => ({
  outline: footprint(planOf(position), size, rotationY),
  bottom: position.y,
  top: position.y + size.y,
})

export const moved = (outline: Point[], by: Point): Point[] => outline.map((p) => add(p, by))

/** The stretch an outline covers along a direction. */
export function extent(outline: Point[], direction: Point): [low: number, high: number] {
  let low = Number.POSITIVE_INFINITY
  let high = Number.NEGATIVE_INFINITY
  for (const point of outline) {
    const at = dot(point, direction)
    if (at < low) low = at
    if (at > high) high = at
  }
  return [low, high]
}

/** Directions across the edges. Two convex shapes are apart if there is a gap along one. */
function normals(outline: Point[]): Point[] {
  return outline.flatMap((a, i) => {
    const b = outline[(i + 1) % outline.length] as Point
    const length = distance(a, b)
    return length < 1e-6 ? [] : [{ x: (b.y - a.y) / length, y: -(b.x - a.x) / length }]
  })
}

export const sameHeights = (a: Body, b: Body) =>
  Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > TOUCH

/**
 * The shortest move that takes `a` out of `b`, or undefined when they don't overlap. Moves for
 * which `allowed` is false are left out.
 */
export function wayOut(
  a: Point[],
  b: Point[],
  allowed: (direction: Point) => boolean = () => true,
): Point | undefined {
  let best: { direction: Point; depth: number } | undefined
  for (const normal of [...normals(a), ...normals(b)]) {
    const [aLow, aHigh] = extent(a, normal)
    const [bLow, bHigh] = extent(b, normal)
    if (Math.min(aHigh - bLow, bHigh - aLow) <= TOUCH) return undefined
    const back = { x: -normal.x, y: -normal.y }
    for (const [direction, depth] of [
      [normal, bHigh - aLow],
      [back, aHigh - bLow],
    ] as const) {
      if ((!best || depth < best.depth - 1e-6) && allowed(direction)) best = { direction, depth }
    }
  }
  return best && { x: best.direction.x * best.depth, y: best.direction.y * best.depth }
}

export const overlapping = (a: Point[], b: Point[]) => {
  for (const normal of [...normals(a), ...normals(b)]) {
    const [aLow, aHigh] = extent(a, normal)
    const [bLow, bHigh] = extent(b, normal)
    if (Math.min(aHigh - bLow, bHigh - aLow) <= TOUCH) return false
  }
  return true
}

export const colliding = (a: Body, b: Body) =>
  sameHeights(a, b) && overlapping(a.outline, b.outline)

export type Stretch = { enter: number; exit: number }

/**
 * Sliding `a` along `direction`, between which distances does it overlap `b`? Negative is
 * backwards. At both ends they just touch. Undefined when it always passes by.
 */
export function slide(a: Point[], b: Point[], direction: Point): Stretch | undefined {
  let enter = Number.NEGATIVE_INFINITY
  let exit = Number.POSITIVE_INFINITY
  for (const normal of [...normals(a), ...normals(b)]) {
    const [aLow, aHigh] = extent(a, normal)
    const [bLow, bHigh] = extent(b, normal)
    const speed = dot(normal, direction)
    if (Math.abs(speed) < 1e-6) {
      if (Math.min(aHigh - bLow, bHigh - aLow) <= TOUCH) return undefined
      continue
    }
    const first = (bLow - aHigh) / speed
    const second = (bHigh - aLow) / speed
    enter = Math.max(enter, Math.min(first, second))
    exit = Math.min(exit, Math.max(first, second))
  }
  return exit - enter > TOUCH ? { enter, exit } : undefined
}

/**
 * How far to slide: to the nearest of the `tempting` distances, otherwise not at all, and never
 * into a `blocked` stretch. Undefined when there is no room within `limit`.
 */
export function settle(blocked: Stretch[], tempting: number[], limit: number): number | undefined {
  const free = (by: number) =>
    Math.abs(by) <= limit &&
    !blocked.some(({ enter, exit }) => by > enter + TOUCH && by < exit - TOUCH)
  const nearest = (options: number[]) =>
    options.filter(free).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)[0]
  if (free(0)) return nearest(tempting) ?? 0
  return nearest([...tempting, ...blocked.flatMap(({ enter, exit }) => [enter, exit])])
}
