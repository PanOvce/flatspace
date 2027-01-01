/**
 * How walls meet at a corner.
 *
 * Every wall end is an `Arm` that leaves the node. Between two neighbouring arms there is a gap,
 * bounded by the left face of one and the right face of the next. Each gap is solved by itself:
 * both faces get a `trim`, the position along the arm where the face starts. It is negative when
 * the face reaches past the node. All arms also touch the node itself, so together they leave no
 * hole, however many there are.
 */
import type { Id, Level, Point } from '@/contracts'
import { add, distance, dot, leftOf, unit } from './vector'

/** Outer corners sharper than about 23 degrees are cut off. In half thicknesses. */
const MITRE_LIMIT = 5
/** How far walls of different thickness in almost one line may slant into each other. */
const SLANT_LIMIT = 2
const SAME_HEIGHT = 1

/**
 * mitre: both faces meet in one point. step: the thinner face ends at the square end of the
 * thicker wall. bevel: a sharp tip, cut off. open: the walls overlap, and neither gives way.
 */
type GapKind = 'mitre' | 'step' | 'bevel' | 'open'
type Gap = { a: number; b: number; kind: GapKind }

type Arm = {
  wallId: Id
  end: 0 | 1
  node: Point
  direction: Point
  angle: number
  half: number
  height: number
  length: number
  /** Looking away from the node. */
  left: number
  right: number
  leftKind: GapKind
  leftFailed: boolean
  rightFailed: boolean
}

export type WallEnds = {
  from: Point
  to: Point
  length: number
  left: [Point, Point]
  right: [Point, Point]
  /** The part of the wall between its joints. Openings are only visible in here. */
  clear: [number, number]
  /** What the room on each side finds at the end of the wall, walking with the room on the left. */
  next: { left: GapKind; right: GapKind }
}

const turn = (from: Arm, to: Arm) => {
  const angle = from.angle - to.angle
  return angle > 0 ? angle : angle + 2 * Math.PI
}

/** Where a face of half thickness `a` and the facing one of `b` cross, along both walls. */
function crossing(a: number, b: number, angle: number): { a: number; b: number } | undefined {
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  if (Math.abs(sin) < 1e-7) return undefined
  return { a: (b + a * cos) / sin, b: (a + b * cos) / sin }
}

function solveGap(a: number, b: number, angle: number): Gap {
  const thick = Math.max(a, b)
  const met = crossing(a, b, angle)
  if (!met) {
    if (Math.cos(angle) > 0) return { a: 0, b: 0, kind: 'open' }
    return { a: 0, b: 0, kind: Math.abs(a - b) < 1e-6 ? 'mitre' : 'step' }
  }
  const slanted = met.a * met.b < 0
  if (slanted && Math.max(Math.abs(met.a), Math.abs(met.b)) > SLANT_LIMIT * thick) {
    const tan = Math.tan(angle)
    return a > b ? { a: 0, b: -b * tan, kind: 'step' } : { a: -a * tan, b: 0, kind: 'step' }
  }
  if (angle > Math.PI && Math.hypot(met.a, a) > MITRE_LIMIT * thick) {
    return { a: 0, b: 0, kind: 'bevel' }
  }
  return { ...met, kind: 'mitre' }
}

/** Fills in the trims of all arms at one node. `arms` run counter-clockwise on the plan. */
function joinArms(arms: Arm[]) {
  const count = arms.length
  const at = (i: number) => arms[((i % count) + count) % count] as Arm
  const join = (a: Arm, b: Arm) => {
    const gap: Gap =
      a === b
        ? { a: 0, b: 0, kind: 'step' }
        : a.leftFailed || b.rightFailed
          ? { a: 0, b: 0, kind: 'open' }
          : solveGap(a.half, b.half, turn(a, b))
    a.left = gap.a
    a.leftKind = gap.kind
    b.right = gap.b
  }
  const first = at(0)
  if (arms.every((arm) => Math.abs(arm.height - first.height) < SAME_HEIGHT)) {
    arms.forEach((arm, i) => {
      join(arm, at(i + 1))
    })
    return
  }

  // A higher wall runs past lower ones as if they weren't there, or it would have a notch above
  // them. The lower ones end at its face.
  const order = arms.map((_, i) => i).sort((i, j) => at(j).height - at(i).height)
  for (const i of order) {
    const arm = at(i)
    const find = (step: 1 | -1) => {
      let j = i + step
      while (at(j) !== arm && at(j).height < arm.height - SAME_HEIGHT) j += step
      return at(j)
    }
    const alone = find(1) === arm
    const level = (other: Arm) => Math.abs(other.height - arm.height) < SAME_HEIGHT
    for (const sign of [1, -1] as const) {
      const pair = (other: Arm) => (sign === 1 ? join(arm, other) : join(other, arm))
      const angleTo = (other: Arm) => (sign === 1 ? turn(arm, other) : turn(other, arm))
      const neighbour = at(i + sign)
      const other = find(sign)
      if (alone) {
        // Nothing of its height to join: it ends square, except that an outer corner is closed.
        pair(angleTo(neighbour) > Math.PI + 1e-7 ? neighbour : arm)
      } else if (level(other)) {
        pair(other)
      } else {
        const outer = angleTo(other) > Math.PI + 1e-7
        const otherAlone = !arms.some(
          (a) => a !== other && a.height >= other.height - SAME_HEIGHT,
        )
        if (outer && otherAlone) pair(other)
        else butt(arm, sign, other, find(sign === 1 ? -1 : 1))
      }
    }
  }
}

/** Ends one face of a low wall at the higher walls on either side of it. */
function butt(arm: Arm, sign: 1 | -1, near: Arm, far: Arm) {
  const failed = sign === 1 ? arm.leftFailed : arm.rightFailed
  let trim = 0
  if (!failed) {
    const nearHit = crossing(arm.half, near.half, sign === 1 ? turn(arm, near) : turn(near, arm))
    // The other neighbour's facing side is seen from behind: same formula, own side mirrored.
    const farHit = crossing(-arm.half, far.half, sign === 1 ? turn(far, arm) : turn(arm, far))
    const nearStart = sign === 1 ? near.right : near.left
    const farStart = sign === 1 ? far.left : far.right
    if (nearHit && nearHit.b >= nearStart - 1e-6 && nearHit.b <= near.length) trim = nearHit.a
    else if (farHit && farHit.b >= farStart - 1e-6 && farHit.b <= far.length) trim = farHit.a
  }
  if (sign === 1) {
    arm.left = trim
    arm.leftKind = 'step'
  } else arm.right = trim
}

/**
 * The ends of every wall. `heights` says which walls may cut into each other above the floor;
 * without it, walls are joined as they stand on the floor.
 */
export function joinWalls(
  { nodes, walls }: Pick<Level, 'nodes' | 'walls'>,
  heights?: Record<Id, number>,
): Map<Id, WallEnds> {
  const byNode = new Map<Id, Arm[]>()
  const pairs: { wallId: Id; from: Point; to: Point; start: Arm; end: Arm }[] = []
  for (const [wallId, wall] of Object.entries(walls)) {
    const from = nodes[wall.from]
    const to = nodes[wall.to]
    if (!from || !to) continue
    const length = distance(from, to)
    if (!(length > 1e-6)) continue
    const arm = (nodeId: Id, node: Point, direction: Point, end: 0 | 1): Arm => {
      const made: Arm = {
        wallId,
        end,
        node,
        direction,
        angle: Math.atan2(direction.y, direction.x),
        half: wall.thickness / 2,
        height: heights?.[wallId] ?? 0,
        length,
        left: 0,
        right: 0,
        leftKind: 'step',
        leftFailed: false,
        rightFailed: false,
      }
      const list = byNode.get(nodeId)
      if (list) list.push(made)
      else byNode.set(nodeId, [made])
      return made
    }
    pairs.push({
      wallId,
      from,
      to,
      start: arm(wall.from, from, unit(from, to), 0),
      end: arm(wall.to, to, unit(to, from), 1),
    })
  }
  for (const arms of byNode.values()) {
    // Counter-clockwise on the plan, where y points down.
    arms.sort((a, b) => b.angle - a.angle)
    joinArms(arms)
  }

  // A wall can be too short for the joints at its ends, such as a stub inside a thick wall. Then
  // the joint that asks most is given up, and the walls simply overlap there.
  const nodeOf = new Map<Arm, Arm[]>()
  for (const arms of byNode.values()) for (const arm of arms) nodeOf.set(arm, arms)
  let todo = pairs
  while (todo.length) {
    const redo = new Set<Arm[]>()
    for (const { start, end } of todo) {
      const least = Math.min(1, start.length / 20)
      const give = (arm: Arm, side: 'left' | 'right') => {
        const arms = nodeOf.get(arm) ?? []
        arm[`${side}Failed`] = true
        redo.add(arms)
      }
      if (start.length - start.left - end.right < least) {
        if (start.left >= end.right) give(start, 'left')
        else give(end, 'right')
      }
      if (start.length - start.right - end.left < least) {
        if (start.right >= end.left) give(start, 'right')
        else give(end, 'left')
      }
    }
    for (const arms of redo) joinArms(arms)
    todo = redo.size ? pairs.filter((p) => redo.has(nodeOf.get(p.start) ?? []) || redo.has(nodeOf.get(p.end) ?? [])) : []
  }

  /** Arriving with the room on the left means leaving the node's gap on the arm's right side. */
  function nextKind(arm: Arm): GapKind {
    const arms = nodeOf.get(arm) ?? []
    const i = arms.indexOf(arm)
    return (arms[(i + arms.length - 1) % arms.length] as Arm).leftKind
  }

  const result = new Map<Id, WallEnds>()
  for (const { wallId, from, to, start, end } of pairs) {
    const { length, half } = start
    const normal = leftOf(start.direction)
    const point = (along: number, side: 1 | -1) =>
      add(add(from, start.direction, along), normal, side * half)
    // The far end looks back, so its left is the wall's right.
    result.set(wallId, {
      from,
      to,
      length,
      left: [point(start.left, 1), point(length - end.right, 1)],
      right: [point(start.right, -1), point(length - end.left, -1)],
      clear: [
        Math.max(0, start.left, start.right),
        length - Math.max(0, end.left, end.right),
      ],
      next: { left: nextKind(end), right: nextKind(start) },
    })
  }
  return result
}

/** The wall from above. */
export const outlineOf = ({ from, to, left, right }: WallEnds): Point[] => [
  left[0],
  left[1],
  to,
  right[1],
  right[0],
  from,
]

/** How far along the wall a point is. */
export const alongWall = ({ from, to, length }: WallEnds, point: Point) =>
  dot({ x: point.x - from.x, y: point.y - from.y }, { x: (to.x - from.x) / length, y: (to.y - from.y) / length })
