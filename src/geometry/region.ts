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
/** A piece of an edge in one direction. `floor` says what is on its left. */
type Half = Edge & {
  angle: number
  length: number
  floor: boolean | undefined
  used: boolean
  twin: Half
  next: Half
}

const half = (a: Point, b: Point) =>
  ({
    a,
    b,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
    length: distance(a, b),
    floor: undefined,
    used: false,
  }) as unknown as Half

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
  // Every piece is walked in both directions, each time round the space on its left. Asking once
  // for each space, and not for each piece, can't leave an outline open where edges almost touch.
  const leaving = new Map<string, Half[]>()
  const halves: Half[] = []
  for (const [id, { a, b }] of pieces) {
    const [there, back] = [half(a, b), half(b, a)]
    there.twin = back
    back.twin = there
    halves.push(there, back)
    const [from, to] = id.split(' ') as [string, string]
    for (const [name, one] of from === key(a)
      ? ([
          [from, there],
          [to, back],
        ] as const)
      : ([
          [to, there],
          [from, back],
        ] as const)) {
      const list = leaving.get(name)
      if (list) list.push(one)
      else leaving.set(name, [one])
    }
  }
  for (const list of leaving.values()) {
    list.sort((p, q) => p.angle - q.angle)
    list.forEach((one, i) => {
      one.twin.next = list[(i + 1) % list.length] as Half
    })
  }
  for (const start of halves) {
    if (start.floor !== undefined) continue
    let longest = start
    for (let one = start; one.floor === undefined; one = one.next) {
      one.floor = false
      if (one.length > longest.length) longest = one
    }
    const { a, b } = longest
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    if (!isFloor(add(middle, leftOf(unit(a, b)), PROBE))) continue
    for (let one = start; !one.floor; one = one.next) one.floor = true
  }
  const edgesOfFloor = halves.filter((one) => one.floor && !one.twin.floor)

  const outlines: Point[][] = []
  const holes: Point[][] = []
  for (const start of edgesOfFloor) {
    const loop: Point[] = []
    let edge: Half | undefined = start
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
        ?.filter((next) => next.floor && !next.twin.floor && !next.used)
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

type Link = { gap: number; i: number; j: number; p: Point; q: Point }

/**
 * The shortest line between two outlines, from `p` after corner `i` of one to `q` after corner `j`
 * of the other. Between corners only, the line could run across the floor.
 */
function shortest(one: Point[], other: Point[]): Link {
  let best: Link = { gap: Infinity, i: 0, j: 0, p: { x: 0, y: 0 }, q: { x: 0, y: 0 } }
  const offer = (corners: Point[], edges: Point[], swapped: boolean) => {
    corners.forEach((corner, i) => {
      edges.forEach((a, j) => {
        const b = edges[(j + 1) % edges.length] as Point
        // The same as `project`, without its many small objects: this runs for all pairs.
        const [dx, dy] = [b.x - a.x, b.y - a.y]
        const along = ((corner.x - a.x) * dx + (corner.y - a.y) * dy) / (dx * dx + dy * dy || 1)
        const t = Math.min(Math.max(along, 0), 1)
        const gap = Math.hypot(a.x + dx * t - corner.x, a.y + dy * t - corner.y)
        // A corner is better than a place as near in the middle of an edge.
        if (gap >= best.gap - 1e-6) return
        const nearest = t === 0 ? a : t === 1 ? b : tidyPoint({ x: a.x + dx * t, y: a.y + dy * t })
        best = swapped
          ? { gap, i: j, j: i, p: nearest, q: corner }
          : { gap, i, j, p: corner, q: nearest }
      })
    })
  }
  offer(one, other, false)
  offer(other, one, true)
  return best
}

/** Connects the nearest piece first, so that no connection crosses another piece. */
function join(main: Point[], pieces: Point[][]): Point[] {
  let rest = pieces.map((piece) => ({ piece, link: shortest(main, piece) }))
  let whole = main
  while (rest.length) {
    const next = rest.reduce((best, one) => (one.link.gap < best.link.gap ? one : best))
    const { i, j, p, q } = next.link
    const { piece } = next
    const around = [...piece.slice(j + 1), ...piece.slice(0, j + 1)]
    whole = withoutRepeats([...whole.slice(0, i + 1), p, q, ...around, q, p, ...whole.slice(i + 1)])
    rest = rest
      .filter((one) => one !== next)
      .map(({ piece }) => ({ piece, link: shortest(whole, piece) }))
  }
  return whole
}

const withoutRepeats = (loop: Point[]) =>
  loop.filter((p, i) => {
    const before = loop.at(i - 1) as Point
    return p.x !== before.x || p.y !== before.y
  })
