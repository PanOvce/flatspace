/** Walls as three.js geometry. */
import type { Point, WallShape } from '@/contracts'
import { MeshBuilder, type Rectangle, type Zones } from './mesh-builder'
import { along, clamp, distance, mix, unit } from './plane'

/** Material slots of a wall. The zones of the left side follow, then those of the right side. */
export const WALL_SLOTS = { left: 0, right: 1, edge: 2, top: 3, zones: 4 } as const

/** Face slots put both sides together. Selection indexes zones within one side. */
export function wallTarget(slot: number, leftCount: number) {
  const index = slot - WALL_SLOTS.zones
  if (index < 0) return { side: slot === WALL_SLOTS.left ? 'left' : 'right' } as const
  return index < leftCount
    ? ({ side: 'left', zone: index } as const)
    : ({ side: 'right', zone: index - leftCount } as const)
}

/** Zones that touch the end of a wall also cover the bit that a joined corner adds to its face. */
const stretch = (zones: readonly Rectangle[], length: number): Rectangle[] =>
  zones.map(({ from, to }) => {
    const [low, high] = [Math.min(from.x, to.x), Math.max(from.x, to.x)]
    return {
      from: { x: low <= 0 ? -Infinity : low, y: from.y },
      to: { x: high >= length ? Infinity : high, y: to.y },
    }
  })

export function wallGeometry(
  { blocks, height, left, right, ends, length }: WallShape,
  leftZones: readonly Rectangle[] = [],
  rightZones: readonly Rectangle[] = [],
) {
  const builder = new MeshBuilder()
  const direction = unit(...ends)
  const position = (p: Point) => along(p, ends[0], direction)
  const zones: Record<'left' | 'right', Zones> = {
    left: { slot: WALL_SLOTS.zones, list: stretch(leftZones, length) },
    right: { slot: WALL_SLOTS.zones + leftZones.length, list: stretch(rightZones, length) },
  }
  // Joined corners move the ends of a face, but openings stay square to the wall.
  const cut = (at: number) => {
    if (at <= 0) return { l: left[0], r: right[0], middle: ends[0] }
    if (at >= length) return { l: left[1], r: right[1], middle: ends[1] }
    const on = ([a, b]: [Point, Point]) =>
      mix(a, b, clamp((at - position(a)) / (position(b) - position(a) || 1), 0, 1))
    const [l, r] = [on(left), on(right)]
    return { l, r, middle: mix(l, r, 0.5) }
  }
  const uv = (p: Point): [number, number] => [
    position(p),
    (p.x - ends[0].x) * -direction.y + (p.y - ends[0].y) * direction.x,
  ]
  for (const block of blocks) {
    const range: [number, number] = [block.bottom, block.top]
    if (range[1] <= range[0]) continue
    const a = cut(block.start)
    const b = cut(block.end)
    // Each side is measured from its left end as seen when facing it, see conventions.ts.
    builder.panel(WALL_SLOTS.right, a.r, b.r, range, position(a.r), zones.right)
    builder.panel(WALL_SLOTS.left, b.l, a.l, range, length - position(b.l), zones.left)
    builder.panel(WALL_SLOTS.edge, a.l, a.middle, range)
    builder.panel(WALL_SLOTS.edge, a.middle, a.r, range, distance(a.l, a.middle))
    builder.panel(WALL_SLOTS.edge, b.r, b.middle, range)
    builder.panel(WALL_SLOTS.edge, b.middle, b.l, range, distance(b.r, b.middle))
    const ring = [a.r, b.r, b.middle, b.l, a.l, a.middle]
    const [topSlot, bottomSlot] = [
      range[1] === height ? WALL_SLOTS.top : WALL_SLOTS.edge,
      range[0] === 0 ? WALL_SLOTS.top : WALL_SLOTS.edge,
    ]
    builder.flat(topSlot, ring, [], range[1], 'up', { uv })
    builder.flat(bottomSlot, ring, [], range[0], 'down', { uv })
  }
  return builder.build()
}
