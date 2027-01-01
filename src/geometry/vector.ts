import type { Point } from '@/contracts'

export const add = (a: Point, b: Point, scale = 1): Point => ({
  x: a.x + b.x * scale,
  y: a.y + b.y * scale,
})
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const unit = (a: Point, b: Point): Point => {
  const length = distance(a, b) || 1
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
}

/** Where two endless lines meet, or undefined when they are (almost) parallel. */
export function intersect(p: Point, d: Point, q: Point, e: Point): Point | undefined {
  const denominator = cross(d, e)
  if (Math.abs(denominator) < 1e-6) return undefined
  return add(p, d, cross(sub(q, p), e) / denominator)
}

/** The nearest point on a line segment, and how far along it is (not limited to the segment). */
export function project(point: Point, a: Point, b: Point) {
  const direction = unit(a, b)
  const along = dot(sub(point, a), direction)
  const length = distance(a, b)
  const nearest = add(a, direction, Math.min(Math.max(along, 0), length))
  return { along, length, nearest, distance: distance(point, nearest) }
}

/** Positive for polygons that run counter-clockwise on the plan (y down). */
export function signedArea(polygon: readonly Point[]): number {
  let sum = 0
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length] as Point
    sum += cross(a, b)
  })
  return -sum / 2
}

export function contains(polygon: readonly Point[], point: Point): boolean {
  let inside = false
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length] as Point
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside
    }
  })
  return inside
}
