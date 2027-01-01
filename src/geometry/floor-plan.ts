/** What the walls enclose, worked out once for each set of nodes and walls. */
import type { Id, Level, Point } from '@/contracts'
import { type Face, findFaces, type HalfWall, type Loop, sideKey } from './graph'
import { joinWalls, outlineOf, type WallEnds } from './joints'
import { bridge, subtract } from './region'
import {
  boxesTouch,
  boxOf,
  contains,
  distance,
  isSimple,
  segmentsTouch,
  signedArea,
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

type Structure = Pick<Level, 'nodes' | 'walls'>
const cache = new WeakMap<Level['walls'], { nodes: Level['nodes']; plan: FloorPlan }>()

export function floorPlan(level: Structure): FloorPlan {
  const found = cache.get(level.walls)
  if (found?.nodes === level.nodes) return found.plan
  const plan = create(level)
  cache.set(level.walls, { nodes: level.nodes, plan })
  return plan
}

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
  return {
    faces,
    faceOf,
    ends,
    floorOf(face) {
      const floor = floors.get(face) ?? measure(face, ends)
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
function measure(face: Face, ends: Map<Id, WallEnds>): Floor {
  const loops = [face, ...face.islands].map((loop) => facesOf(loop, ends))
  const traced = loops.map(trace)
  const [outline, ...holes] = traced
  if (
    outline &&
    holes.every((hole) => hole !== undefined) &&
    signedArea(outline) > 0 &&
    holes.every((hole) => signedArea(hole) < 0) &&
    traced.every((loop) => loop && isSimple(loop)) &&
    apart(outline, holes)
  ) {
    const area = holes.reduce((sum, hole) => sum + signedArea(hole), signedArea(outline))
    return { outline, holes, area }
  }
  const walls = new Set(loops.flat().map(({ wall }) => wall))
  // An island is solid as a whole: the rooms inside it are not part of this one.
  const islands = face.islands.map((island) => island.points)
  const result = subtract(face.points, [...islands, ...[...walls].map(outlineOf)])
  const area = [...result.outlines, ...result.holes].reduce((sum, p) => sum + signedArea(p), 0)
  return { ...bridge(result), area: Math.max(0, area) }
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
