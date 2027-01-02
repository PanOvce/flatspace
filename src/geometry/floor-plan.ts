/** What the walls enclose, worked out once for each set of nodes and walls. */
import type { Id, Level, Point } from '@/contracts'
import { type Face, findFaces, type HalfWall, type Loop, sideKey } from './graph'
import { joinWalls, outlineOf, type WallEnds } from './joints'
import { bridge, subtract } from './region'
import {
  add,
  type Box,
  boxesTouch,
  boxOf,
  contains,
  cross,
  distance,
  dot,
  eachEdge,
  isSimple,
  leftOf,
  project,
  segmentsTouch,
  signedArea,
  sub,
  unit,
} from './vector'

export type Floor = { outline: Point[]; holes: Point[][]; area: number }

export type FloorPlan = {
  faces: Face[]
  /** Which face each wall side looks at, by `sideKey`. The outside isn't one. */
  faceOf: Map<string, Face>
  /** Walls as they stand on the floor. */
  ends: Map<Id, WallEnds>
  floorOf(face: Face): Floor
}

/** Less than 10 x 10 cm of floor is a gap between walls, not a room. */
export const MIN_FLOOR = 10_000

/** Walls that reach less than this into a room only do so by rounding. */
const REACH = 0.1

type Solid = { wall: WallEnds; outline: Point[]; box: Box }
type Structure = Pick<Level, 'nodes' | 'walls'>

/**
 * Remembers a result for each pair of walls and nodes. Both count: while a corner is dragged, the
 * flat before and after the edit have the same walls, and both are needed again and again.
 */
export function cachePerStructure<T>() {
  const cache = new WeakMap<Level['walls'], WeakMap<Level['nodes'], T>>()
  return {
    get: ({ nodes, walls }: Structure) => cache.get(walls)?.get(nodes),
    set({ nodes, walls }: Structure, value: T) {
      const byNodes = cache.get(walls) ?? new WeakMap<Level['nodes'], T>()
      cache.set(walls, byNodes.set(nodes, value))
      return value
    },
  }
}

const plans = cachePerStructure<FloorPlan>()
export const floorPlan = (level: Structure): FloorPlan =>
  plans.get(level) ?? plans.set(level, create(level))

function create(level: Structure): FloorPlan {
  const faces = findFaces(level)
  const ends = joinWalls(level)
  const faceOf = new Map<string, Face>()
  for (const face of faces) {
    for (const loop of [face, ...face.islands]) {
      for (const half of loop.halves) faceOf.set(sideKey(half), face)
    }
  }
  const floors = new Map<Face, Floor>()
  const solids = [...ends.values()].map((wall) => {
    const outline = outlineOf(wall)
    return { wall, outline, box: boxOf(outline) }
  })
  return {
    faces,
    faceOf,
    ends,
    floorOf(face) {
      const floor = floors.get(face) ?? measure(face, ends, solids)
      floors.set(face, floor)
      return floor
    },
  }
}

const facesOf = (loop: Loop, ends: Map<Id, WallEnds>) =>
  loop.halves.flatMap((half) => {
    const wall = ends.get(half.wallId)
    return wall ? [{ half, wall }] : []
  })

/** The wall faces along a loop, or undefined when walls overlap somewhere. */
function trace(sides: { half: HalfWall; wall: WallEnds }[]): Point[] | undefined {
  const points: Point[] = []
  const push = (p: Point) => {
    const last = points.at(-1)
    if (!last || distance(last, p) > 1e-3) points.push(p)
  }
  for (const { half, wall } of sides) {
    const kind = wall.next[half.side]
    if (kind === 'open') return undefined
    const line = half.side === 'left' ? wall.left : ([wall.right[1], wall.right[0]] as const)
    push(line[0])
    push(line[1])
    // The dent in a cut-off tip reaches to the node.
    if (kind === 'bevel') push(half.b)
  }
  while (points.length > 1 && distance(points[0] as Point, points.at(-1) as Point) <= 1e-3) {
    points.pop()
  }
  return points
}

/** The floor between the wall faces. */
function measure(face: Face, ends: Map<Id, WallEnds>, solids: Solid[]): Floor {
  const box = boxOf(face.points)
  const nearby = solids.filter((solid) => boxesTouch(solid.box, box))
  const coversFloor = (floor: Point[][]) => {
    const edges = edgesOf(floor)
    return nearby.some((solid) => reachesInto(solid, floor, edges))
  }
  const loops = [face, ...face.islands].map((loop) => facesOf(loop, ends))
  const traced = loops.map(trace)
  const [outline, ...holes] = traced
  if (
    outline &&
    holes.every((hole) => hole !== undefined) &&
    signedArea(outline) > 0 &&
    holes.every((hole) => signedArea(hole) < 0) &&
    traced.every((loop) => loop && isSimple(loop)) &&
    apart(outline, holes) &&
    !coversFloor([outline, ...holes])
  ) {
    const area = holes.reduce((sum, hole) => sum + signedArea(hole), signedArea(outline))
    return { outline, holes, area }
  }
  const walls = new Set(loops.flat().map(({ wall }) => wall))
  // An island is solid as a whole: the rooms inside it are not part of this one.
  const islands = face.islands.map((island) => island.points)
  // A thick wall can reach through a thin or short one into a room it doesn't belong to.
  const space = [face.points, ...islands]
  const edges = edgesOf(space)
  const strangers = nearby.filter(
    (solid) => !walls.has(solid.wall) && reachesInto(solid, space, edges),
  )
  const result = subtract(face.points, [
    ...islands,
    ...[...walls].map(outlineOf),
    ...strangers.map(({ outline }) => outline),
  ])
  const area = [...result.outlines, ...result.holes].reduce((sum, p) => sum + signedArea(p), 0)
  return { ...bridge(result), area: Math.max(0, area) }
}

/** `normal` points away from the floor, when all of the floor is on one side of the edge. */
type FloorEdge = { a: Point; b: Point; box: Box; normal: Point | undefined }
const edgesOf = (loops: Point[][]): FloorEdge[] => {
  const edges: FloorEdge[] = []
  const outline = loops[0] as Point[]
  for (const loop of loops) {
    eachEdge(loop, (a, b) => {
      const left = leftOf(unit(a, b))
      const normal = { x: -left.x, y: -left.y }
      const whole = loop === outline && outline.every((p) => dot(sub(p, a), normal) <= REACH / 2)
      edges.push({ a, b, box: boxOf([a, b]), normal: whole ? normal : undefined })
    })
  }
  return edges
}

/**
 * Whether a wall covers floor, more than by rounding. `loops` are an outline and its holes. Walls
 * normally only touch the edge, so every stretch of their own edge between two meetings is tested.
 */
function reachesInto({ outline, box }: Solid, loops: Point[][], edges: FloorEdge[]): boolean {
  const close = edges.filter((edge) => boxesTouch(edge.box, box))
  // Without an edge nearby the wall is outside, or stands free on the floor.
  const isFloor = (p: Point) => loops.every((loop, i) => contains(loop, p) === (i === 0))
  if (!close.length) return isFloor(outline[0] as Point)
  // The quick answer for most walls: they stand beyond one side of the room.
  for (const { a, normal } of close) {
    if (normal && outline.every((p) => dot(sub(p, a), normal) >= -REACH / 2)) return false
  }
  let a = outline.at(-1) as Point
  for (const b of outline) {
    const start = a
    a = b
    const d = sub(b, start)
    const length = Math.hypot(d.x, d.y)
    if (length < REACH) continue
    const stops = [0, 1]
    for (const edge of close) {
      const e = sub(edge.b, edge.a)
      const from = sub(edge.a, start)
      const denominator = cross(d, e)
      if (denominator === 0) continue
      const t = cross(from, e) / denominator
      const u = cross(from, d) / denominator
      if (t > 0 && t < 1 && u >= 0 && u <= 1) stops.push(t)
    }
    if (stops.length > 2) stops.sort((s, t) => s - t)
    for (let i = 1; i < stops.length; i++) {
      const [s, t] = [stops[i - 1] as number, stops[i] as number]
      if ((t - s) * length < REACH) continue
      const middle = add(start, d, (s + t) / 2)
      if (close.some((edge) => project(middle, edge.a, edge.b).distance <= REACH)) continue
      if (isFloor(middle)) return true
    }
  }
  return false
}

/** Holes lie inside the outline, and no two outlines touch. */
function apart(outline: Point[], holes: Point[][]): boolean {
  const all = [outline, ...holes]
  const boxes = all.map((loop) => boxOf(loop))
  for (let i = 1; i < all.length; i++) {
    const hole = all[i] as Point[]
    if (!contains(outline, hole[0] as Point)) return false
    for (let j = 0; j < i; j++) {
      const other = all[j] as Point[]
      if (!boxesTouch(boxes[i] as (typeof boxes)[0], boxes[j] as (typeof boxes)[0])) continue
      if (j > 0 && (contains(other, hole[0] as Point) || contains(hole, other[0] as Point))) {
        return false
      }
      for (let p = 0; p < hole.length; p++) {
        for (let q = 0; q < other.length; q++) {
          const [a, b] = [hole[p], hole[(p + 1) % hole.length]] as [Point, Point]
          const [c, d] = [other[q], other[(q + 1) % other.length]] as [Point, Point]
          if (segmentsTouch(a, b, c, d)) return false
        }
      }
    }
  }
  return true
}
