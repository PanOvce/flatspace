import {
  type Defaults,
  type Item,
  type Level,
  type Point,
  toRadians,
  type Vec3,
  type WallShape,
} from '@/contracts'
import { service } from '@/core'

/** Saved positions are rounded, so an item flush with an angled wall can reach slightly into it. */
const TOUCH = 0.5

function corners({ x, y }: Point, size: Vec3, angle: number) {
  const c = Math.cos(toRadians(angle)),
    s = Math.sin(toRadians(angle))
  const corner = (dx: number, dz: number) => ({ x: x + dx * c + dz * s, y: y + dz * c - dx * s })
  const w = size.x / 2
  const d = size.z / 2
  // Clockwise on the plan so the inside of each edge has positive cross product.
  return [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)]
}

export function outline(item: Item) {
  return corners({ x: item.position.x, y: item.position.z }, item.size, item.rotationY)
}

// Clip the joined wall outline at each opening, keeping the mitres at both ends.
function clip(points: Point[], distance: (p: Point) => number) {
  const result: Point[] = []
  let a = points.at(-1)
  if (!a) return result
  for (const b of points) {
    const da = distance(a),
      db = distance(b)
    const inside = da >= 0
    if (inside !== db >= 0) {
      const t = da / (da - db)
      result.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
    }
    if (db >= 0) result.push(b)
    a = b
  }
  return result
}

function wallSolids(wall: WallShape) {
  const [a, b] = wall.ends
  const u = (p: Point) => ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / wall.length
  return wall.blocks.map(({ start, end, bottom, top }) => {
    let points = wall.outline
    if (start > 0) points = clip(points, (p) => u(p) - start)
    if (end < wall.length) points = clip(points, (p) => end - u(p))
    return { points, bottom, top }
  })
}

export function obstructionTest(level: Level, defaults: Defaults) {
  const solids = Object.values(service('geometry').wallShapes(level, defaults)).flatMap(wallSolids)
  for (const col of Object.values(level.columns)) {
    solids.push({
      points: corners(col.position, col.size, col.rotation),
      bottom: 0,
      top: col.size.y,
    })
  }
  return (item: Item) => {
    const size = {
      ...item.size,
      x: Math.max(item.size.x - 2 * TOUCH, TOUCH),
      z: Math.max(item.size.z - 2 * TOUCH, TOUCH),
    }
    const box = outline({ ...item, size })
    return solids.some(({ points, bottom, top }) => {
      if (item.position.y >= top || item.position.y + item.size.y <= bottom) return false
      // Positive intersection area excludes contact along a face or at a corner.
      let polygon = points
      let a = box.at(-1)
      if (!a) return false
      for (const b of box) {
        const start = a
        polygon = clip(
          polygon,
          (p) => (b.x - start.x) * (p.y - start.y) - (b.y - start.y) * (p.x - start.x),
        )
        a = b
      }
      let area = 0
      let previous = polygon.at(-1)
      if (!previous) return false
      for (const p of polygon) {
        area += previous.x * p.y - previous.y * p.x
        previous = p
      }
      return Math.abs(area) > 1e-5
    })
  }
}
