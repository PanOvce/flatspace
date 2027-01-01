import type { Id, Point, WallShape } from '@/contracts'
import { add, cross, distance, dot, leftOf, parallel, sub, unit } from './math'

/**
 * Moves a column against the wall faces it is close to, so that it stands flush with them, also in
 * a corner.
 */
export function standAgainstWalls(
  shapes: Record<Id, WallShape>,
  position: Point,
  { x: width, z: depth }: { x: number; z: number },
  rotation: number,
  radius: number,
): Point {
  const turn = (-rotation * Math.PI) / 180
  const across = { x: Math.cos(turn), y: Math.sin(turn) }
  const along = { x: -across.y, y: across.x }
  /** Half the size of the column, measured in this direction. */
  const reach = (normal: Point) =>
    (Math.abs(dot(across, normal)) * width + Math.abs(dot(along, normal)) * depth) / 2
  const gaps = Object.values(shapes)
    .flatMap(({ left, right }) => [left, [right[1], right[0]] as const])
    .flatMap(([a, b]) => {
      const direction = unit(a, b)
      // Both faces now run with the free side on their left.
      const normal = leftOf(direction)
      const from = sub(position, a)
      const beside = dot(from, direction)
      if (beside < -radius || beside > distance(a, b) + radius) return []
      const gap = -cross(direction, from) - reach(normal)
      return Math.abs(gap) <= radius ? [{ normal, gap }] : []
    })
    .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))
  const [first] = gaps
  if (!first) return position
  const moved = add(position, first.normal, -first.gap)
  const second = gaps.find(({ normal }) => !parallel(normal, first.normal))
  if (!second) return moved
  // Along the first wall until it touches the second one.
  const slide = leftOf(first.normal)
  const left = second.gap - first.gap * dot(first.normal, second.normal)
  return add(moved, slide, -left / dot(slide, second.normal))
}
