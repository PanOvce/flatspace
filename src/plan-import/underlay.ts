/** Where the picture lies on the plan. See UNDERLAY in `contracts/conventions.ts`. */
import type { Level, Point } from '@/contracts'
import type { Size } from './preparation'
import { apply, invert, type Matrix, placed } from './transform'

export type Underlay = NonNullable<Level['underlay']>
type Placement = Omit<Underlay, 'assetId'>

/** Where the editor shows an empty project. */
const EMPTY_CENTRE = { x: 4000, y: 3000 }

/** From pixels of the stored picture to millimetres on the plan. */
export const pixelToPlan = ({ offset, rotation, mmPerPixel }: Placement): Matrix =>
  placed(offset, rotation, mmPerPixel)

/** From millimetres on the plan to pixels of the stored picture. */
export const planToPixel = (underlay: Placement): Matrix => invert(pixelToPlan(underlay))

/** The offset that puts one pixel of the picture on one point of the plan. */
function offsetFor(pixel: Point, point: Point, rotation: number, mmPerPixel: number): Point {
  const from = apply(placed({ x: 0, y: 0 }, rotation, mmPerPixel), pixel)
  return { x: point.x - from.x, y: point.y - from.y }
}

/** The same picture with another scale or turn, while one of its pixels stays where it is. */
export function changedAround<T extends Placement>(
  underlay: T,
  pixel: Point,
  change: { rotation?: number; mmPerPixel?: number },
): T {
  const rotation = tidyAngle(change.rotation ?? underlay.rotation)
  const { mmPerPixel = underlay.mmPerPixel } = change
  const point = apply(pixelToPlan(underlay), pixel)
  return {
    ...underlay,
    rotation,
    mmPerPixel,
    offset: offsetFor(pixel, point, rotation, mmPerPixel),
  }
}

/** Above -180 up to 180, with two decimals. */
export function tidyAngle(degrees: number): number {
  const turned = (((degrees % 360) + 540) % 360) - 180
  return Math.round((turned === -180 ? 180 : turned) * 100) / 100 + 0
}

/** The middle of the flat that is drawn. Without walls, of whatever else is there. */
export function middleOfFlat(level: Level): Point {
  const walls = Object.values(level.nodes)
  const points = walls.length
    ? walls
    : [
        ...Object.values(level.columns).map(({ position }) => position),
        ...Object.values(level.items).map(({ position }) => ({ x: position.x, y: position.z })),
      ]
  if (!points.length) return EMPTY_CENTRE
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
  return { x: middle(points.map(({ x }) => x)), y: middle(points.map(({ y }) => y)) }
}

/** A new picture, with its middle on the middle of the flat. The flat itself never moves. */
export function newUnderlay(
  assetId: string,
  { width, height }: Size,
  mmPerPixel: number,
  level: Level,
): Underlay {
  const middle = { x: width / 2, y: height / 2 }
  return {
    assetId,
    mmPerPixel,
    rotation: 0,
    offset: offsetFor(middle, middleOfFlat(level), 0, mmPerPixel),
  }
}
