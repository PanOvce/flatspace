/** Small helpers for points on the plan, in millimetres. */
import { leftNormal, type Point } from '@/contracts'

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const add = (a: Point, b: Point, scale = 1): Point => ({
  x: a.x + b.x * scale,
  y: a.y + b.y * scale,
})
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
export const mix = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})
export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

/** Unit vector from `a` to `b`. */
export const unit = (a: Point, b: Point): Point => {
  const n = leftNormal(a, b)
  return { x: -n.y, y: n.x }
}

/** Distance of `p` from `a`, measured along the unit vector `direction`. */
export const along = (p: Point, a: Point, direction: Point) => dot(add(p, a, -1), direction)

/** The sides of a polygon, including the one that closes it. */
export const edges = (polygon: readonly Point[]): [Point, Point][] =>
  polygon.map((a, i) => [a, polygon[(i + 1) % polygon.length] as Point])

/** Positive for polygons that run counter-clockwise on the plan (y down). */
export const signedArea = (polygon: readonly Point[]) =>
  edges(polygon).reduce((sum, [a, b]) => sum - (a.x * b.y - a.y * b.x) / 2, 0)

export function contains(polygon: readonly Point[], point: Point): boolean {
  let inside = false
  for (const [a, b] of edges(polygon)) {
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside
    }
  }
  return inside
}

export function segmentDistance(point: Point, [a, b]: [Point, Point]) {
  const length = distance(a, b)
  if (!length) return distance(point, a)
  const direction = unit(a, b)
  return distance(point, add(a, direction, clamp(along(point, a, direction), 0, length)))
}
