/**
 * Conventions every module follows. Read this before touching geometry.
 *
 * UNITS    Millimetres and degrees everywhere in the project document and in services.
 *          Metres and radians only inside three.js, converted with the helpers below.
 *
 * PLAN     `Point { x, y }`. x grows to the right, y grows DOWN, like SVG and the screen.
 * 3D       `Vec3 { x, y, z }`. y is height above the floor. Plan (x, y) is 3D (x, _, z),
 *          so the plan is the 3D world seen from above, never mirrored.
 *
 * ROTATION `rotationY` is three.js `rotation.y`: positive turns counter-clockwise on the plan.
 *          SVG `rotate()` turns clockwise, so the plan uses `rotate(-rotationY)`.
 *
 * WALLS    Walking from `from` to `to`, `left` is the side on your left hand (see `leftNormal`).
 *          A wall going right has its left side at the top of the plan.
 *          Nodes are on the wall's centre line.
 * WALL SIDE COORDINATES  Finishes, zones and attachments on a wall side use (u, v) as seen when
 *          facing that side: u from its left end, v up from the floor. So u runs from `from`
 *          to `to` on the right side, and from `to` to `from` on the left side.
 *          u is 0 at the NODE, measured along the centre line, not at the joined corner. On the
 *          right side it is the same as an opening's `offset`.
 * OPENINGS `offset` is the distance from the `from` node to the opening's nearest edge, along the
 *          centre line. `sill` is the height of its lower edge.
 *          `swing`: 'left' hinges at the edge nearest `from`, 'right' at the other edge.
 *          'in' opens towards the wall's left side, 'out' towards its right side.
 * ROOMS    `wallSides` go round the room with the room on your left: counter-clockwise on the plan.
 *
 * ITEMS    `position` is the centre of the item's footprint, at its lowest point.
 *          The front faces +z (down on the plan) at rotationY 0. `size` is before rotation:
 *          x width, y height, z depth. This also holds for wall and ceiling items.
 *          `position` and `rotationY` are always the real placement; `attachedTo` says what the
 *          item follows.
 *          In 3D, `userData.part` on a mesh or one of its parents names the part of the item type
 *          it belongs to. That is how a click finds the part.
 * COLUMNS  `rotation` is counter-clockwise on the plan, like `rotationY`.
 * UNDERLAY `offset` is where the image's top left pixel lies on the plan. `rotation` turns the
 *          image counter-clockwise around that point.
 *
 * COMPASS  `northAngle` is how far north is turned clockwise from the top of the plan.
 *          `sun.direction` is where the sun stands, clockwise from north. 90 is east.
 */
import type { Point, Vec3 } from './project'

export const MM_PER_M = 1000
export const toMetres = (mm: number) => mm / MM_PER_M
export const toMillimetres = (m: number) => m * MM_PER_M
export const toRadians = (degrees: number) => (degrees * Math.PI) / 180
export const toDegrees = (radians: number) => (radians * 180) / Math.PI

type Triple = [x: number, y: number, z: number]

/** A document position in millimetres as a three.js position in metres. */
export const vecToWorld = (v: Vec3): Triple => [toMetres(v.x), toMetres(v.y), toMetres(v.z)]
/** A plan point at a height, in millimetres, as a three.js position in metres. */
export const planToWorld = (p: Point, height = 0): Triple => [
  toMetres(p.x),
  toMetres(height),
  toMetres(p.y),
]
/** The plan point below a three.js position. */
export const worldToPlan = (v: { x: number; z: number }): Point => ({
  x: toMillimetres(v.x),
  y: toMillimetres(v.z),
})

/** Unit vector pointing to the left of someone walking from `a` to `b` on the plan. */
export function leftNormal(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: (b.y - a.y) / length, y: -(b.x - a.x) / length }
}

/** Unit vector from the flat towards the sun, in 3D axes. */
export function sunVector(
  sun: { elevation: number; direction: number },
  northAngle: number,
): Triple {
  const turn = toRadians(sun.direction + northAngle)
  const up = toRadians(sun.elevation)
  return [Math.sin(turn) * Math.cos(up), Math.sin(up), -Math.cos(turn) * Math.cos(up)]
}
