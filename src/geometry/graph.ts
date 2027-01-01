/** The walls as a graph: which outlines their centre lines enclose, and what stands inside them. */
import type { Id, Level, Point, Room, Side } from '@/contracts'
import { boxOf, contains, distance, signedArea } from './vector'

export type WallSide = Room['wallSides'][number]
export const sideKey = ({ wallId, side }: WallSide) => `${wallId}:${side}`

/** One wall side in walking direction, with the side on your left. */
export type HalfWall = {
  wallId: Id
  side: Side
  from: Id
  a: Point
  b: Point
  length: number
}

/** A closed walk along wall sides, always with the same space on your left. */
export type Loop = { halves: HalfWall[]; points: Point[]; area: number }

/** An enclosed space. `islands` are the outsides of what stands free inside it. */
export type Face = Loop & { islands: Loop[] }

type Node = HalfWall & { angle: number; group: number; twin: Node; next: Node; seen: boolean }

const MIN_LENGTH = 1e-6
/** Loops below a square millimetre are rounding errors. */
const MIN_AREA = 1

export function findFaces({ nodes, walls }: Pick<Level, 'nodes' | 'walls'>): Face[] {
  const around = new Map<Id, Node[]>()
  const all: Node[] = []
  for (const [wallId, { from, to }] of Object.entries(walls)) {
    const a = nodes[from]
    const b = nodes[to]
    if (!a || !b) continue
    const length = distance(a, b)
    if (!(length > MIN_LENGTH)) continue
    const half = (start: Id, p: Point, q: Point, side: Side) => {
      const angle = Math.atan2(q.y - p.y, q.x - p.x)
      const made = { wallId, side, from: start, a: p, b: q, length, angle, group: -1, seen: false }
      const list = around.get(start)
      if (list) list.push(made as unknown as Node)
      else around.set(start, [made as unknown as Node])
      all.push(made as unknown as Node)
      return made as unknown as Node
    }
    const there = half(from, a, b, 'left')
    const back = half(to, b, a, 'right')
    there.twin = back
    back.twin = there
  }
  // Arriving at a corner, the next wall is the first one clockwise from where you came.
  for (const list of around.values()) {
    list.sort((p, q) => p.angle - q.angle)
    list.forEach((half, i) => {
      half.twin.next = list[(i + 1) % list.length] as Node
    })
  }

  let groups = 0
  for (const start of all) {
    if (start.group >= 0) continue
    const queue = [start]
    start.group = groups
    for (let half = queue.pop(); half; half = queue.pop()) {
      for (const other of [half.twin, ...(around.get(half.from) ?? [])]) {
        if (other.group >= 0) continue
        other.group = groups
        queue.push(other)
      }
    }
    groups++
  }

  const faces: (Face & { group: number })[] = []
  /** The outside of each connected group of walls. */
  const outsides: (Loop | undefined)[] = []
  for (const start of all) {
    if (start.seen) continue
    const halves: Node[] = []
    for (let half = start; !half.seen; half = half.next) {
      half.seen = true
      halves.push(half)
    }
    const points = halves.map((half) => half.a)
    const loop = { halves, points, area: signedArea(points) }
    if (halves.length > 2 && loop.area > MIN_AREA) {
      faces.push({ ...loop, islands: [], group: start.group })
    } else if (loop.area < (outsides[start.group]?.area ?? Infinity)) {
      outsides[start.group] = loop
    }
  }

  if (groups > 1) {
    const boxes = faces.map((face) => boxOf(face.points))
    outsides.forEach((outside, group) => {
      const probe = outside?.points[0]
      if (!outside || !probe) return
      let home: Face | undefined
      faces.forEach((face, i) => {
        const box = boxes[i]
        if (face.group === group || !box || (home && home.area <= face.area)) return
        if (probe.x < box.left || probe.x > box.right) return
        if (probe.y < box.top || probe.y > box.bottom) return
        if (contains(face.points, probe)) home = face
      })
      home?.islands.push(outside)
    })
  }
  return faces
}
