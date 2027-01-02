/**
 * Invisible copies of walls, ceilings and closed doors that only cast shadows. With these the sun
 * comes in through windows, open doors and openings only, however the 3D view draws its walls.
 */
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'
import {
  type Defaults,
  type GeometryService,
  type Id,
  type Level,
  type Point,
  planToWorld,
  type WallShape,
} from '@/contracts'

/** Only shadow cameras look at this layer, so the casters never appear in the picture. */
export const CASTER_LAYER = 11

/** Walls reach a little above ceilings and ceilings a little into walls, so that no light slips through. */
const RAISE = 40
const OVERLAP = 50

function slicer({ ends, left, right, length }: WallShape) {
  const dx = (ends[1].x - ends[0].x) / length
  const dy = (ends[1].y - ends[0].y) / length
  const along = (p: Point) => (p.x - ends[0].x) * dx + (p.y - ends[0].y) * dy
  const on = ([a, b]: [Point, Point], s: number): Point => {
    const t = (s - along(a)) / (along(b) - along(a) || 1)
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
  }
  return (s: number): { l: Point; r: Point; end?: Point } => {
    if (s <= 0) return { l: left[0], r: right[0], end: ends[0] }
    if (s >= length) return { l: left[1], r: right[1], end: ends[1] }
    return { l: on(left, s), r: on(right, s) }
  }
}

export function casterGeometry(
  level: Level,
  defaults: Defaults,
  geometry: Pick<GeometryService, 'wallShapes' | 'roomShapes'>,
  openDoors: Record<Id, boolean>,
): BufferGeometry {
  const positions: number[] = []
  const triangle = (a: Point, b: Point, c: Point, ha: number, hb = ha, hc = ha) =>
    positions.push(...planToWorld(a, ha), ...planToWorld(b, hb), ...planToWorld(c, hc))
  const upright = (a: Point, b: Point, bottom: number, top: number) => {
    triangle(a, b, b, bottom, bottom, top)
    triangle(a, b, a, bottom, top, top)
  }

  const shapes = geometry.wallShapes(level, defaults)
  for (const shape of Object.values(shapes)) {
    const at = slicer(shape)
    for (const { start, end, bottom, top } of shape.blocks) {
      const a = at(start)
      const b = at(end)
      const ring = [a.l, b.l, ...(b.end ? [b.end] : []), b.r, a.r, ...(a.end ? [a.end] : [])]
      // Half-height walls keep their height: their top is in plain view.
      const raised = top >= shape.height && !level.walls[shape.wallId]?.height ? top + RAISE : top
      ring.forEach((p, i) => {
        upright(p, ring[(i + 1) % ring.length] as Point, bottom, raised)
      })
      for (let i = 1; i + 1 < ring.length; i++) {
        for (const height of [bottom, raised]) {
          triangle(ring[0] as Point, ring[i] as Point, ring[i + 1] as Point, height)
        }
      }
    }
  }
  for (const [id, { kind, wallId, offset, width, height, sill }] of Object.entries(
    level.openings,
  )) {
    const shape = shapes[wallId]
    if (kind !== 'door' || openDoors[id] || !shape) continue
    const at = slicer(shape)
    const middle = (s: number) => {
      const { l, r } = at(Math.min(shape.length, Math.max(0, s)))
      return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 }
    }
    upright(middle(offset - 5), middle(offset + width + 5), sill, sill + height + 5)
  }
  for (const { roomId, outline, holes } of Object.values(geometry.roomShapes(level))) {
    const height = (level.rooms[roomId]?.ceilingHeight ?? defaults.wallHeight) + RAISE / 2
    const vectors = (points: Point[]) => points.map((p) => new Vector2(p.x, p.y))
    const all = [outline, ...holes].flat()
    for (const [a, b, c] of ShapeUtils.triangulateShape(vectors(outline), holes.map(vectors))) {
      triangle(
        all[a as number] as Point,
        all[b as number] as Point,
        all[c as number] as Point,
        height,
      )
    }
    for (const ring of [outline, ...holes]) {
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length] as Point
        const length = Math.hypot(q.x - p.x, q.y - p.y)
        if (!length) return
        const ex = ((q.x - p.x) / length) * OVERLAP
        const ey = ((q.y - p.y) / length) * OVERLAP
        // To both sides, which is simpler than knowing which way a ring turns.
        const corner = (point: Point, e: number, n: number) => ({
          x: point.x + ex * e - ey * n,
          y: point.y + ey * e + ex * n,
        })
        const ring4 = [corner(p, -1, 1), corner(q, 1, 1), corner(q, 1, -1), corner(p, -1, -1)]
        triangle(ring4[0] as Point, ring4[1] as Point, ring4[2] as Point, height)
        triangle(ring4[0] as Point, ring4[2] as Point, ring4[3] as Point, height)
      })
    }
  }
  const result = new BufferGeometry()
  result.setAttribute('position', new Float32BufferAttribute(positions, 3))
  return result
}
