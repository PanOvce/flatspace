/** Flat affine transforms: x' = a x + c y + e and y' = b x + d y + f, like a canvas or SVG matrix. */
import { type Point, toRadians } from '@/contracts'

export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

export const apply = ([a, b, c, d, e, f]: Matrix, { x, y }: Point): Point => ({
  x: a * x + c * y + e,
  y: b * x + d * y + f,
})

/** First `first`, then `second`. */
export function combine(second: Matrix, first: Matrix): Matrix {
  const [a, b, c, d, e, f] = second
  const [g, h, i, j, k, l] = first
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ]
}

export function invert([a, b, c, d, e, f]: Matrix): Matrix {
  const size = a * d - b * c
  return [
    d / size,
    -b / size,
    -c / size,
    a / size,
    (c * f - d * e) / size,
    (b * e - a * f) / size,
  ]
}

/** Cosine and sine, exact for quarter turns. */
export function cosSin(degrees: number): [number, number] {
  if (degrees % 90 === 0) {
    const quarter = (((degrees / 90) % 4) + 4) % 4
    return ([[1, 0] as const, [0, 1] as const, [-1, 0] as const, [0, -1] as const][quarter] ?? [
      1, 0,
    ]) as [number, number]
  }
  const angle = toRadians(degrees)
  return [Math.cos(angle), Math.sin(angle)]
}

/**
 * Scales and turns around the origin, then moves it to `to`. Positive degrees turn
 * counter-clockwise as seen on the screen, where y points down.
 */
export function placed(to: Point, degrees: number, scale = 1): Matrix {
  const [cos, sin] = cosSin(degrees)
  return [cos * scale, -sin * scale, sin * scale, cos * scale, to.x, to.y]
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))
