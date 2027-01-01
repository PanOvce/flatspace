/** Walls as three.js geometry. */
import type { Defaults, Id, Level, Point, WallShape } from '@/contracts'
import { service } from '@/core'
import { MeshBuilder, type Rectangle, type Zones } from './mesh-builder'
import { along, clamp, distance, mix, unit } from './plane'

/**
 * A layer of a wall. Corners are joined differently above a half-height wall than beside it, so a
 * wall that touches a lower one has more than one layer.
 */
export type WallSlice = { bottom: number; top: number; shape: WallShape }

const sameEnds = (a: WallShape, b: WallShape) =>
  [0, 1].every((i) =>
    (['left', 'right'] as const).every(
      (side) => distance(a[side][i] as Point, b[side][i] as Point) < 0.01,
    ),
  )

export function wallSlices(level: Level, defaults: Defaults): Record<Id, WallSlice[]> {
  const { wallShapes } = service('geometry')
  const whole = wallShapes(level, defaults)
  const heightOf = (id: Id) => whole[id]?.height ?? 0
  const heights = [...new Set(Object.values(whole).map((shape) => shape.height))]
  heights.sort((a, b) => a - b)
  const slices: Record<Id, WallSlice[]> = {}
  let bottom = 0
  for (const top of heights) {
    const walls = Object.entries(level.walls)
      .filter(([id]) => heightOf(id) >= top)
      .map(([id, wall]) => [id, { ...wall, height: heightOf(id) }])
    // The same flat without the walls that end below this layer.
    const shapes = bottom
      ? wallShapes({ ...level, rooms: {}, walls: Object.fromEntries(walls) }, defaults)
      : whole
    for (const [id, shape] of Object.entries(shapes)) {
      const own = slices[id] ?? []
      const last = own.at(-1)
      if (last && sameEnds(last.shape, shape)) last.top = top
      else own.push({ bottom, top, shape })
      slices[id] = own
    }
    bottom = top
  }
  return slices
}

/** Material slots of a wall. The zones of the left side follow, then those of the right side. */
export const WALL_SLOTS = { left: 0, right: 1, edge: 2, top: 3, zones: 4 } as const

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
  slices: readonly WallSlice[],
  leftZones: readonly Rectangle[] = [],
  rightZones: readonly Rectangle[] = [],
) {
  const builder = new MeshBuilder()
  const wallTop = slices.at(-1)?.top ?? 0
  for (const { bottom: low, top: high, shape } of slices) {
    const { left, right, ends, length } = shape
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
    for (const block of shape.blocks) {
      const range: [number, number] = [Math.max(low, block.bottom), Math.min(high, block.top)]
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
        range[1] === wallTop ? WALL_SLOTS.top : WALL_SLOTS.edge,
        range[0] === 0 ? WALL_SLOTS.top : WALL_SLOTS.edge,
      ]
      builder.flat(topSlot, ring, [], range[1], 'up', { uv })
      builder.flat(bottomSlot, ring, [], range[0], 'down', { uv })
    }
  }
  return builder.build()
}
