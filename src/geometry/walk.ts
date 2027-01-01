/** STAND-IN (package A): a circle against wall centre lines. */
import type { GeometryService, Level, Point } from '@/contracts'
import { contains, project } from './vector'

type Options = Parameters<GeometryService['walk']>[3]

function blocked(level: Level, point: Point, { radius, openDoors, obstacles = [] }: Options) {
  for (const [wallId, wall] of Object.entries(level.walls)) {
    const a = level.nodes[wall.from]
    const b = level.nodes[wall.to]
    if (!a || !b) continue
    const hit = project(point, a, b)
    if (hit.distance >= wall.thickness / 2 + radius) continue
    const doorway = Object.entries(level.openings).some(
      ([id, opening]) =>
        opening.wallId === wallId &&
        opening.sill === 0 &&
        (opening.kind === 'opening' || openDoors[id]) &&
        hit.along > opening.offset + radius &&
        hit.along < opening.offset + opening.width - radius,
    )
    if (!doorway) return true
  }
  return obstacles.some(
    (polygon) =>
      contains(polygon, point) ||
      polygon.some((a, i) => {
        const b = polygon[(i + 1) % polygon.length] as Point
        return project(point, a, b).distance < radius
      }),
  )
}

export const walk: GeometryService['walk'] = (level, from, to, options) => {
  if (!blocked(level, to, options)) return to
  const sideways = [
    { x: to.x, y: from.y },
    { x: from.x, y: to.y },
  ].find((point) => !blocked(level, point, options))
  // Someone who is already stuck, for example in a wall that was just drawn, may walk out.
  return sideways ?? (blocked(level, from, options) ? to : from)
}
