/**
 * The floor of a room when the quick way fails: walls that overlap, rooms squeezed by thick walls,
 * partitions that end at the face of a wall instead of its centre line.
 *
 * All edges are cut where they cross. What has floor on exactly one side is the floor's edge.
 */
import type { Point } from '@/contracts'
import {
  add,
  type Box,
  boxesTouch,
  boxOf,
  contains,
  cross,
  distance,
  eachEdge,
  leftOf,
  project,
  signedArea,
  sub,
  tidyPoint,
  unit,
} from './vector'

/** How far beside an edge we look for floor. */
const PROBE = 0.02
/** Smaller pieces are rounding errors. In square millimetres. */
const MIN_PIECE = 100

type Edge = { a: Point; b: Point }

/** `inside` minus all `solids`. Outlines run counter-clockwise, holes clockwise. */
export function subtract(
  inside: Point[],
  solids: Point[][],
): { outlines: Point[][]; holes: Point[][] } {
  const edges: (Edge & { box: Box; cuts: Point[] })[] = []
  for (const polygon of [inside, ...solids]) {
    eachEdge(polygon.map(tidyPoint), (a, b) => {
      if (a.x === b.x && a.y === b.y) return
      edges.push({ a, b, box: boxOf([a, b], 0.01), cuts: [a, b] })
    })
  }
  edges.forEach((edge, i) => {
    for (let j = i + 1; j < edges.length; j++) {
      const other = edges[j] as (typeof edges)[number]
      if (boxesTouch(edge.box, other.box)) cut(edge, other)
    }
  })

  const pieces = new Map<string, Edge>()
  const key = (p: Point) => `${p.x},${p.y}`
  for (const { a, b, cuts } of edges) {
    const direction = unit(a, b)
    const order = cuts
      .map((p) => ({ p, along: (p.x - a.x) * direction.x + (p.y - a.y) * direction.y }))
      .sort((p, q) => p.along - q.along)
    for (let i = 1; i < order.length; i++) {
      const p = (order[i - 1] as (typeof order)[number]).p
      const q = (order[i] as (typeof order)[number]).p
      const [from, to] = [key(p), key(q)]
      if (from !== to) pieces.set(from < to ? `${from} ${to}` : `${to} ${from}`, { a: p, b: q })
    }
  }

  const boxes = solids.map((solid) => boxOf(solid))
  const isFloor = (p: Point) =>
    contains(inside, p) &&
    !solids.some((solid, i) => {
      const box = boxes[i] as Box
      return (
        p.x >= box.left &&
        p.x <= box.right &&
        p.y >= box.top &&
        p.y <= box.bottom &&
        contains(solid, p)
      )
    })
  const leaving = new Map<string, (Edge & { angle: number; used: boolean })[]>()
  for (const { a, b } of pieces.values()) {
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const normal = leftOf(unit(a, b))
    const left = isFloor(add(middle, normal, PROBE))
    if (left === isFloor(add(middle, normal, -PROBE))) continue
    const [from, to] = left ? [a, b] : [b, a]
    const edge = { a: from, b: to, angle: Math.atan2(to.y - from.y, to.x - from.x), used: false }
    const list = leaving.get(key(from))
    if (list) list.push(edge)
    else leaving.set(key(from), [edge])
  }

  const outlines: Point[][] = []
  const holes: Point[][] = []
  for (const start of [...leaving.values()].flat()) {
    const loop: Point[] = []
    let edge: typeof start | undefined = start
    while (edge && !edge.used) {
      edge.used = true
      loop.push(edge.a)
      const back: number = Math.atan2(edge.a.y - edge.b.y, edge.a.x - edge.b.x)
      const turn = (angle: number) => {
        const t = (angle - back) % (2 * Math.PI)
        return t > 1e-9 ? t : t + 2 * Math.PI
      }
      edge = leaving
        .get(key(edge.b))
        ?.filter((next) => !next.used)
        .sort((p, q) => turn(p.angle) - turn(q.angle))[0]
    }
    const clean = simplify(loop)
    const area = signedArea(clean)
    if (area > MIN_PIECE) outlines.push(clean)
    else if (area < -MIN_PIECE) holes.push(clean)
  }
  return { outlines, holes }
}

function cut(p: Edge & { cuts: Point[] }, q: Edge & { cuts: Point[] }) {
  // Ends that touch the other edge come first: their exact position is known.
  let touching = false
  for (const [one, other] of [
    [p, q],
    [q, p],
  ] as const) {
    for (const end of [one.a, one.b]) {
      const hit = project(end, other.a, other.b)
      if (hit.distance > 0.005) continue
      other.cuts.push(end)
      touching = true
    }
  }
  if (touching) return
  const d = sub(p.b, p.a)
  const e = sub(q.b, q.a)
  const denominator = cross(d, e)
  if (denominator === 0) return
  const t = cross(sub(q.a, p.a), e) / denominator
  const u = cross(sub(q.a, p.a), d) / denominator
  if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return
  const point = tidyPoint(add(p.a, d, t))
  p.cuts.push(point)
  q.cuts.push(point)
}

/** Leaves out points in the middle of a straight line, and repeated ones. */
export function simplify(loop: Point[]): Point[] {
  const points = [...loop]
  for (let i = 0; points.length > 2 && i < points.length; ) {
    const before = points[(i + points.length - 1) % points.length] as Point
    const here = points[i] as Point
    const after = points[(i + 1) % points.length] as Point
    const line = project(here, before, after)
    const straight = line.distance < 0.005 || distance(before, here) < 0.005
    if (straight) {
      points.splice(i, 1)
      i = Math.max(0, i - 1)
    } else i++
  }
  return points
}

/**
 * Makes one outline of several pieces of floor, joined by lines without width. A room is one
 * outline in the contract, even when a partition almost cuts it in two. Floor that is shut in by
 * overlapping walls of an island belongs to the hole around it in the same way.
 */
export function bridge({ outlines, holes }: { outlines: Point[][]; holes: Point[][] }): {
  outline: Point[]
  holes: Point[][]
} {
  const rings = holes.toSorted((a, b) => signedArea(b) - signedArea(a))
  const [main = [], ...pieces] = outlines.toSorted((a, b) => signedArea(b) - signedArea(a))
  const loose: Point[][] = []
  for (const piece of pieces) {
    const around = rings.findIndex((ring) => contains(ring, piece[0] as Point))
    if (around < 0) loose.push(piece)
    else rings[around] = join(rings[around] as Point[], [piece])
  }
  return { outline: join(main, loose), holes: rings }
}

/** Connects the nearest piece first, so that no connection crosses another piece. */
function join(main: Point[], pieces: Point[][]): Point[] {
  const rest = [...pieces]
  let whole = main
  while (rest.length) {
    let best = { gap: Infinity, piece: 0, i: 0, j: 0 }
    rest.forEach((piece, index) => {
      whole.forEach((p, i) => {
        piece.forEach((q, j) => {
          const gap = distance(p, q)
          if (gap < best.gap) best = { gap, piece: index, i, j }
        })
      })
    })
    const [piece = []] = rest.splice(best.piece, 1)
    whole = [
      ...whole.slice(0, best.i + 1),
      ...piece.slice(best.j),
      ...piece.slice(0, best.j + 1),
      ...whole.slice(best.i),
    ]
  }
  return whole
}
