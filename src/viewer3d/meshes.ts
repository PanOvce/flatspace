/** Walls, floors and ceilings as three.js geometry, in metres, with UVs in metres. */
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three'
import { type Point, planToWorld, toMetres, type WallShape } from '@/contracts'

type Uv = [u: number, v: number]
type Corner = { at: Point; height: number; uv: Uv }

/** Material order of the groups in a wall's geometry. */
export const WALL_GROUPS = { left: 0, right: 1, other: 2 } as const

class Builder {
  private positions: number[] = []
  private normals: number[] = []
  private uvs: number[] = []

  /** A flat polygon, with its corners counter-clockwise when seen from the front. */
  face(corners: Corner[]) {
    const points = corners.map(({ at, height }) => new Vector3(...planToWorld(at, height)))
    for (let i = 1; i + 1 < corners.length; i++) {
      const [a, b, c] = [points[0], points[i], points[i + 1]] as [Vector3, Vector3, Vector3]
      const normal = b.clone().sub(a).cross(c.clone().sub(a))
      if (normal.lengthSq() < 1e-14) continue
      normal.normalize()
      for (const [point, corner] of [
        [a, corners[0]],
        [b, corners[i]],
        [c, corners[i + 1]],
      ] as [Vector3, Corner][]) {
        this.positions.push(...point.toArray())
        this.normals.push(...normal.toArray())
        this.uvs.push(...corner.uv.map(toMetres))
      }
    }
  }

  get count() {
    return this.positions.length / 3
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    return geometry
  }
}

const mix = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function wallGeometry({ blocks, left, right, ends, length }: WallShape): BufferGeometry {
  const builder = new Builder()
  const groups: [start: number, material: number][] = []
  const direction = { x: (ends[1].x - ends[0].x) / length, y: (ends[1].y - ends[0].y) / length }
  const along = (p: Point) => (p.x - ends[0].x) * direction.x + (p.y - ends[0].y) * direction.y

  // Joined corners move the ends of a face, but openings stay square to the wall.
  const slice = (position: number) => {
    if (position <= 0) return { l: left[0], r: right[0], middle: ends[0] }
    if (position >= length) return { l: left[1], r: right[1], middle: ends[1] }
    const on = ([a, b]: [Point, Point]) =>
      mix(a, b, (position - along(a)) / (along(b) - along(a) || 1))
    const l = on(left)
    const r = on(right)
    return { l, r, middle: mix(l, r, 0.5) }
  }

  const sides = (material: number) => {
    for (const { start, end, bottom, top } of blocks) {
      const a = slice(start)
      const b = slice(end)
      if (material === WALL_GROUPS.right) {
        // Seen from the right side, `from` is at the left: u runs from `from` to `to`.
        const u = (p: Point) => gap(right[0], p)
        builder.face([
          { at: a.r, height: bottom, uv: [u(a.r), bottom] },
          { at: b.r, height: bottom, uv: [u(b.r), bottom] },
          { at: b.r, height: top, uv: [u(b.r), top] },
          { at: a.r, height: top, uv: [u(a.r), top] },
        ])
      } else if (material === WALL_GROUPS.left) {
        const u = (p: Point) => gap(left[1], p)
        builder.face([
          { at: b.l, height: bottom, uv: [u(b.l), bottom] },
          { at: a.l, height: bottom, uv: [u(a.l), bottom] },
          { at: a.l, height: top, uv: [u(a.l), top] },
          { at: b.l, height: top, uv: [u(b.l), top] },
        ])
      } else {
        const flat = (at: Point, height: number): Corner => ({ at, height, uv: [at.x, at.y] })
        const ring = [a.r, b.r, b.middle, b.l, a.l, a.middle]
        builder.face(ring.map((p) => flat(p, top)))
        builder.face(ring.toReversed().map((p) => flat(p, bottom)))
        for (const [p, q] of [
          [a.l, a.middle],
          [a.middle, a.r],
          [b.r, b.middle],
          [b.middle, b.l],
        ] as [Point, Point][]) {
          const width = gap(p, q)
          builder.face([
            { at: p, height: bottom, uv: [0, bottom] },
            { at: q, height: bottom, uv: [width, bottom] },
            { at: q, height: top, uv: [width, top] },
            { at: p, height: top, uv: [0, top] },
          ])
        }
      }
    }
  }
  for (const material of Object.values(WALL_GROUPS)) {
    groups.push([builder.count, material])
    sides(material)
  }
  const geometry = builder.build()
  groups.forEach(([start, material], i) => {
    geometry.addGroup(start, (groups[i + 1]?.[0] ?? builder.count) - start, material)
  })
  return geometry
}

/** A floor (facing up) or a ceiling (facing down). UVs are plan coordinates. */
export function flatGeometry(
  outline: Point[],
  holes: Point[][],
  height: number,
  facing: 'up' | 'down',
): BufferGeometry {
  const toVectors = (points: Point[]) => points.map((p) => new Vector2(p.x, p.y))
  const all = [outline, ...holes].flat()
  const triangles = ShapeUtils.triangulateShape(toVectors(outline), holes.map(toVectors))
  const builder = new Builder()
  for (const triangle of triangles) {
    const [a, b, c] = triangle.map((i) => all[i]) as [Point, Point, Point]
    const turnsUp = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0
    const points = turnsUp === (facing === 'up') ? [a, b, c] : [a, c, b]
    builder.face(points.map((at) => ({ at, height, uv: [at.x, at.y] })))
  }
  return builder.build()
}
