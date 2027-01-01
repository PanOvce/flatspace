import type { Point } from '@/contracts'

export const add = (a: Point, b: Point, scale = 1): Point => ({
  x: a.x + b.x * scale,
  y: a.y + b.y * scale,
})
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value))
export const roundTo = (value: number, step: number) => Math.round(value / step) * step

/** Direction from `a` to `b` with length 1. Zero when they are the same point. */
export const unit = (a: Point, b: Point): Point => {
  const length = distance(a, b) || 1
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
}

/** Removes the noise of sines and square roots: a thousandth of a millimetre is enough. */
export const tidy = (p: Point): Point => ({ x: roundTo(p.x, 0.001), y: roundTo(p.y, 0.001) })

/** Sine of the largest angle, about half a degree, at which two directions count as parallel. */
const PARALLEL = 0.01
export const parallel = (a: Point, b: Point) => Math.abs(cross(a, b)) < PARALLEL

/** The nearest point of a line segment, and how far along it is, limited to the segment. */
export function nearestOnSegment(point: Point, a: Point, b: Point) {
  const direction = unit(a, b)
  const along = clamp(dot(sub(point, a), direction), 0, distance(a, b))
  const nearest = add(a, direction, along)
  return { along, nearest, distance: distance(point, nearest) }
}

/** SVG angle in degrees, clockwise on the screen. */
export const screenAngle = (a: Point, b: Point) =>
  (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

/** The same line, turned so that text along it is never upside down. */
export const uprightAngle = (degrees: number) => {
  const half = ((degrees % 180) + 180) % 180
  return half > 90.001 ? half - 180 : half
}

/** Angle between two directions, 0 to 180 degrees. */
export const angleBetween = (a: Point, b: Point) =>
  (Math.abs(Math.atan2(cross(a, b), dot(a, b))) * 180) / Math.PI

/** Dragging moves in steps of this size, finer when zoomed in. */
export const stepFor = (mmPerPixel: number) => (mmPerPixel > 5 ? 100 : mmPerPixel > 2 ? 50 : 10)

/** Corners of a rectangle that is turned counter-clockwise, as in the document. */
export function rectangle(centre: Point, width: number, depth: number, rotation: number): Point[] {
  const turn = (-rotation * Math.PI) / 180
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx = 0, sy = 0]) => {
    const [x, y] = [(sx * width) / 2, (sy * depth) / 2]
    return { x: centre.x + x * cos - y * sin, y: centre.y + x * sin + y * cos }
  })
}

/** Edges of a closed outline. Edges that continue in a straight line become one. */
export function straightEdges(outline: readonly Point[]): [Point, Point][] {
  const corners = outline.filter((point, i) => {
    const before = outline.at(i - 1) as Point
    const after = outline[(i + 1) % outline.length] as Point
    const [a, b] = [unit(before, point), unit(point, after)]
    return !(parallel(a, b) && dot(a, b) > 0)
  })
  return corners.map((point, i) => [point, corners[(i + 1) % corners.length] as Point])
}

/** A direction turned a quarter counter-clockwise on the plan. */
export const leftOf = (direction: Point): Point => ({ x: direction.y, y: -direction.x })
