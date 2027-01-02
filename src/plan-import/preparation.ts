/**
 * What the user does to the loaded picture before it goes into the project. Everything is kept in
 * pixels of the loaded picture, so going back to an earlier step never loses the later ones.
 */
import type { Point } from '@/contracts'
import { clamp, combine, cosSin, distance, type Matrix, placed } from './transform'

export type Size = { width: number; height: number }
export type Rect = Size & { x: number; y: number }

export type Preparation = {
  crop: Rect
  /** Counter-clockwise quarter turns, 0 to 3. */
  quarters: number
  /** Small counter-clockwise turn in degrees on top of that, -45 to 45. */
  angle: number
  /** Up to two points whose real distance is known. */
  points: Point[]
  /** Real distance between them in millimetres. */
  length?: number
}

/** Longest side of a stored picture. Safari can't draw more than 4096 x 4096. */
export const MAX_SIDE = 4096
const MIN_CROP = 16
/** Points closer together than this say nothing about the scale. */
const MIN_DISTANCE = 5

export const untouched = ({ width, height }: Size): Preparation => ({
  crop: { x: 0, y: 0, width, height },
  quarters: 0,
  angle: 0,
  points: [],
})

export type Result = Size & {
  /** From pixels of the loaded picture to pixels of the finished one. */
  matrix: Matrix
  /** Finished pixels per loaded pixel. Below 1 only if turning made the picture too large. */
  scale: number
}

/** The finished picture: the cropped part, turned, with white corners where needed. */
export function result({
  crop,
  quarters,
  angle,
}: Pick<Preparation, 'crop' | 'quarters' | 'angle'>): Result {
  const degrees = quarters * 90 + angle
  const [cos, sin] = cosSin(degrees).map(Math.abs) as [number, number]
  const full = {
    width: crop.width * cos + crop.height * sin,
    height: crop.width * sin + crop.height * cos,
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(full.width, full.height))
  const width = Math.max(1, Math.round(full.width * scale))
  const height = Math.max(1, Math.round(full.height * scale))
  const middle = { x: crop.x + crop.width / 2, y: crop.y + crop.height / 2 }
  const turn = placed({ x: width / 2, y: height / 2 }, degrees, scale)
  const matrix = combine(turn, [1, 0, 0, 1, -middle.x, -middle.y])
  return { width, height, scale, matrix }
}

/** Real size of one pixel of the finished picture, or undefined while the scale isn't known. */
export function mmPerPixel(preparation: Preparation): number | undefined {
  const [a, b] = preparation.points
  const { length } = preparation
  if (!a || !b || !length) return undefined
  const pixels = distance(a, b)
  if (pixels < MIN_DISTANCE) return undefined
  return length / (pixels * result(preparation).scale)
}

/** The smallest turn that makes a line level or upright, in degrees with two decimals. */
export function straightening(a: Point, b: Point): number {
  const slope = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return Math.round((slope - 90 * Math.round(slope / 90)) * 100) / 100 + 0
}

/** A crop rectangle between two corners, in whole pixels inside the picture. */
export function cropBetween(a: Point, b: Point, { width, height }: Size): Rect | undefined {
  const side = (p: number, q: number, size: number) => {
    const start = Math.round(clamp(Math.min(p, q), 0, size))
    return [start, Math.round(clamp(Math.max(p, q), 0, size)) - start] as const
  }
  const [x, w] = side(a.x, b.x, width)
  const [y, h] = side(a.y, b.y, height)
  if (w < Math.min(MIN_CROP, width) || h < Math.min(MIN_CROP, height)) return undefined
  return { x, y, width: w, height: h }
}

export const corners = ({ x, y, width, height }: Rect): [Point, Point, Point, Point] => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
]

export type Grip = { x: -1 | 0 | 1; y: -1 | 0 | 1 }

/** The edge or corner of the crop rectangle near a point; x -1 is the left edge. */
export function gripAt(crop: Rect, point: Point, reach: number): Grip | undefined {
  const near = (value: number, start: number, size: number): -1 | 0 | 1 | undefined => {
    const [before, after] = [Math.abs(value - start), Math.abs(value - start - size)]
    if (Math.min(before, after) <= reach) return before < after ? -1 : 1
    return value > start && value < start + size ? 0 : undefined
  }
  const x = near(point.x, crop.x, crop.width)
  const y = near(point.y, crop.y, crop.height)
  return x === undefined || y === undefined || (!x && !y) ? undefined : { x, y }
}

/** The crop rectangle after dragging an edge or corner. It can't turn inside out. */
export function resized(crop: Rect, grip: Grip, by: Point, size: Size): Rect {
  const [a, , b] = corners(crop)
  if (grip.x < 0) a.x = Math.min(a.x + by.x, b.x - MIN_CROP)
  if (grip.x > 0) b.x = Math.max(b.x + by.x, a.x + MIN_CROP)
  if (grip.y < 0) a.y = Math.min(a.y + by.y, b.y - MIN_CROP)
  if (grip.y > 0) b.y = Math.max(b.y + by.y, a.y + MIN_CROP)
  return cropBetween(a, b, size) ?? crop
}

export const moved = (crop: Rect, by: Point, size: Size): Rect => ({
  ...crop,
  x: Math.round(clamp(crop.x + by.x, 0, size.width - crop.width)),
  y: Math.round(clamp(crop.y + by.y, 0, size.height - crop.height)),
})

export const isWhole = (crop: Rect, { width, height }: Size) =>
  crop.width === width && crop.height === height
