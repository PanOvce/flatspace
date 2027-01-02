/** Collects flat faces into one three.js geometry, in metres, with UVs in metres. */
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three'
import { type Point, planToWorld, toMetres } from '@/contracts'
import { clamp, distance, mix } from './plane'

type Corner = { at: Point; height: number; uv: [u: number, v: number] }
export type Rectangle = { from: Point; to: Point }
type Range = [from: number, to: number]

/** Zones painted on a face. The zone with index i is drawn with the material `slot + i`. */
export type Zones = { slot: number; list: readonly Rectangle[] }
const noZones: Zones = { slot: 0, list: [] }

/** Cuts a range where zones begin and end. */
function cuts(low: number, high: number, at: number[]): Range[] {
  const points = [low, ...at.filter((p) => p > low && p < high).sort((a, b) => a - b), high]
  return points
    .slice(1)
    .map((to, i): Range => [points[i] as number, to])
    .filter(([from, to]) => to > from)
}

const zoneEdges = (zones: Zones, axis: 'x' | 'y') =>
  zones.list.flatMap(({ from, to }) => [from[axis], to[axis]])

/** The material of a spot. Later zones cover earlier ones. */
function slotAt(zones: Zones, base: number, x: number, y: number) {
  const index = zones.list.findLastIndex(
    ({ from, to }) =>
      x > Math.min(from.x, to.x) &&
      x < Math.max(from.x, to.x) &&
      y > Math.min(from.y, to.y) &&
      y < Math.max(from.y, to.y),
  )
  return index < 0 ? base : zones.slot + index
}

/** Keeps the part of a convex polygon between two values of one coordinate. */
function clip(polygon: Point[], axis: 'x' | 'y', [low, high]: Range): Point[] {
  const half = (points: Point[], limit: number, sign: 1 | -1) =>
    points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length] as Point
      const da = (a[axis] - limit) * sign
      const db = (b[axis] - limit) * sign
      const kept = da >= 0 ? [a] : []
      return da * db < 0 ? [...kept, mix(a, b, da / (da - db))] : kept
    })
  return half(half(polygon, low, 1), high, -1)
}

export class MeshBuilder {
  private slots: { positions: number[]; normals: number[]; uvs: number[] }[] = []

  /** A flat convex polygon, with its corners counter-clockwise when seen from the front. */
  face(slot: number, corners: Corner[]) {
    const points = corners.map(({ at, height }) => new Vector3(...planToWorld(at, height)))
    while (this.slots.length <= slot) this.slots.push({ positions: [], normals: [], uvs: [] })
    const { positions, normals, uvs } = this.slots[slot] as (typeof this.slots)[number]
    for (let i = 1; i + 1 < corners.length; i++) {
      const [a, b, c] = [points[0], points[i], points[i + 1]] as [Vector3, Vector3, Vector3]
      const normal = b.clone().sub(a).cross(c.clone().sub(a))
      if (normal.lengthSq() < 1e-14) continue
      normal.normalize()
      for (const index of [0, i, i + 1]) {
        positions.push(...(points[index] as Vector3).toArray())
        normals.push(...normal.toArray())
        uvs.push(...(corners[index] as Corner).uv.map(toMetres))
      }
    }
  }

  /** An upright rectangle. `left` and `right` are as seen from the front, `u` is at `left`. */
  panel(
    slot: number,
    left: Point,
    right: Point,
    [bottom, top]: Range,
    u = 0,
    zones: Zones = noZones,
  ) {
    const width = distance(left, right)
    if (width < 1e-6 || top <= bottom) return
    const at = (position: number) => mix(left, right, clamp((position - u) / width, 0, 1))
    for (const [u0, u1] of cuts(u, u + width, zoneEdges(zones, 'x'))) {
      for (const [v0, v1] of cuts(bottom, top, zoneEdges(zones, 'y'))) {
        this.face(slotAt(zones, slot, (u0 + u1) / 2, (v0 + v1) / 2), [
          { at: at(u0), height: v0, uv: [u0, v0] },
          { at: at(u1), height: v0, uv: [u1, v0] },
          { at: at(u1), height: v1, uv: [u1, v1] },
          { at: at(u0), height: v1, uv: [u0, v1] },
        ])
      }
    }
  }

  /** A level polygon of any shape. Without `uv`, its UVs are plan coordinates. */
  flat(
    slot: number,
    outline: Point[],
    holes: Point[][],
    height: number,
    facing: 'up' | 'down',
    { zones = noZones, uv = ({ x, y }: Point): Corner['uv'] => [x, y] } = {},
  ) {
    const vectors = (points: Point[]) => points.map((p) => new Vector2(p.x, p.y))
    const all = [outline, ...holes].flat()
    const columns = cuts(-Infinity, Infinity, zoneEdges(zones, 'x'))
    const rows = cuts(-Infinity, Infinity, zoneEdges(zones, 'y'))
    for (const triangle of ShapeUtils.triangulateShape(vectors(outline), holes.map(vectors))) {
      const [a, b, c] = triangle.map((i) => all[i]) as [Point, Point, Point]
      const turnsUp = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0
      const points = turnsUp === (facing === 'up') ? [a, b, c] : [a, c, b]
      for (const column of columns) {
        for (const row of rows) {
          const piece = zones.list.length ? clip(clip(points, 'x', column), 'y', row) : points
          if (piece.length < 3) continue
          const middle = piece.reduce((sum, p) => ({ x: sum.x + p.x, y: sum.y + p.y }))
          const into = slotAt(zones, slot, middle.x / piece.length, middle.y / piece.length)
          this.face(
            into,
            piece.map((at) => ({ at, height, uv: uv(at) })),
          )
        }
      }
    }
  }

  /** A block with straight sides, `y` being its height. */
  box(slot: number, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range) {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return
    const p = (x: number, y: number): Point => ({ x, y })
    this.panel(slot, p(x0, z1), p(x1, z1), [y0, y1], x0)
    this.panel(slot, p(x1, z0), p(x0, z0), [y0, y1], -x1)
    this.panel(slot, p(x1, z1), p(x1, z0), [y0, y1], -z1)
    this.panel(slot, p(x0, z0), p(x0, z1), [y0, y1], z0)
    const ring = [p(x0, z0), p(x0, z1), p(x1, z1), p(x1, z0)]
    this.flat(slot, ring, [], y1, 'up')
    this.flat(slot, ring, [], y0, 'down')
  }

  /** One group per material slot that was used. */
  build() {
    const geometry = new BufferGeometry()
    let start = 0
    this.slots.forEach(({ positions }, slot) => {
      const count = positions.length / 3
      if (count) geometry.addGroup(start, count, slot)
      start += count
    })
    const all = (name: 'positions' | 'normals' | 'uvs') => this.slots.flatMap((slot) => slot[name])
    geometry.setAttribute('position', new Float32BufferAttribute(all('positions'), 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(all('normals'), 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(all('uvs'), 2))
    return geometry
  }
}
