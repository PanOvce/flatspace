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
/** Turns a direction a quarter to the left. Same as `leftNormal` for a unit vector. */
export const leftOf = (direction: Point): Point => ({ x: direction.y, y: -direction.x })

/** Away with noise like 2999.9999999999995. Also turns -0 into 0. */
export const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0
export const tidyPoint = (p: Point): Point => ({ x: tidy(p.x), y: tidy(p.y) })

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

/** Calls back for every edge of a closed polygon. */
export function eachEdge(polygon: readonly Point[], run: (a: Point, b: Point) => void) {
  let a = polygon[polygon.length - 1]
  for (const b of polygon) {
    run(a as Point, b)
    a = b
  }
}

/** Positive for polygons that run counter-clockwise on the plan (y down). */
export function signedArea(polygon: readonly Point[]): number {
  const origin = polygon[0]
  if (!origin) return 0
  let sum = 0
  // Relative to a corner, so that flats far from the origin keep their precision.
  eachEdge(polygon, (a, b) => {
    sum += cross(sub(a, origin), sub(b, origin))
  })
  return -sum / 2 + 0
}

export function contains(polygon: readonly Point[], point: Point): boolean {
  let inside = false
  eachEdge(polygon, (a, b) => {
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside
    }
  })
  return inside
}

export type Box = { left: number; top: number; right: number; bottom: number }

export function boxOf(points: readonly Point[], margin = 0): Box {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (const { x, y } of points) {
    box.left = Math.min(box.left, x - margin)
    box.right = Math.max(box.right, x + margin)
    box.top = Math.min(box.top, y - margin)
    box.bottom = Math.max(box.bottom, y + margin)
  }
  return box
}

export const boxesTouch = (a: Box, b: Box) =>
  a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom

/** Whether two line segments touch or cross. */
export function segmentsTouch(a: Point, b: Point, c: Point, d: Point): boolean {
  if (!boxesTouch(boxOf([a, b]), boxOf([c, d]))) return false
  const side = (p: Point, q: Point, r: Point) => Math.sign(cross(sub(q, p), sub(r, p)))
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0
}

/** Whether a closed outline never touches or crosses itself. */
export function isSimple(polygon: readonly Point[]): boolean {
  const count = polygon.length
  if (count < 3) return false
  for (let i = 0; i < count; i++) {
    const a = polygon[i] as Point
    const b = polygon[(i + 1) % count] as Point
    for (let j = i + 1; j < count; j++) {
      const c = polygon[j] as Point
      const d = polygon[(j + 1) % count] as Point
      if (j === i + 1 || (i === 0 && j === count - 1)) {
        // Neighbours share a corner; they may only not fold back onto each other.
        const [u, v] = j === i + 1 ? [sub(a, b), sub(d, b)] : [sub(b, a), sub(c, a)]
        const scale = Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)
        if (scale === 0 || (Math.abs(cross(u, v)) <= 1e-9 * scale && dot(u, v) > 0)) return false
      } else if (segmentsTouch(a, b, c, d)) return false
    }
  }
  return true
}
