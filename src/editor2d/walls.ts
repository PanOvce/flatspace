/** Moving walls and corners. Joints and rooms follow by themselves through `geometry`. */
import { type Id, type Level, leftNormal, type Point, type Side, type WallShape } from '@/contracts'
import { add, distance, dot, parallel, sub, unit } from './math'

export type End = 'from' | 'to'
/** New positions of corners. */
export type Moves = Record<Id, Point>
/** Wall pieces that continue each other, with their corners in order. */
export type Line = { walls: Id[]; nodes: Id[] }

/** Corners closer than this are the same corner. */
const SAME_POINT = 1
/** A corner slides along a neighbouring wall only if it isn't too flat; about 20 degrees. */
const MIN_ACROSS = 0.35

export const otherEnd = (end: End): End => (end === 'from' ? 'to' : 'from')

export const wallsAt = (level: Level, nodeId: Id): Id[] =>
  Object.keys(level.walls).filter(
    (id) => level.walls[id]?.from === nodeId || level.walls[id]?.to === nodeId,
  )

export function wallDirection(level: Level, wallId: Id): Point {
  const wall = level.walls[wallId]
  const from = wall && level.nodes[wall.from]
  const to = wall && level.nodes[wall.to]
  return from && to ? unit(from, to) : { x: 0, y: 0 }
}

/** All pieces in one straight line with this wall, such as a long wall that others join. */
export function straightLine(level: Level, wallId: Id): Line {
  const wall = level.walls[wallId]
  if (!wall) return { walls: [], nodes: [] }
  const direction = wallDirection(level, wallId)
  const walls = [wallId]
  const nodes = [wall.from, wall.to]
  for (const end of ['to', 'from'] as const) {
    const sign = end === 'to' ? 1 : -1
    let at = wall[end]
    for (;;) {
      const next = wallsAt(level, at).find((id) => {
        if (walls.includes(id)) return false
        const piece = wallDirection(level, id)
        const away = level.walls[id]?.from === at ? 1 : -1
        return parallel(piece, direction) && dot(piece, direction) * away * sign > 0
      })
      const piece = next && level.walls[next]
      if (!piece) break
      at = piece.from === at ? piece.to : piece.from
      if (nodes.includes(at)) break
      walls.push(next)
      if (end === 'to') nodes.push(at)
      else nodes.unshift(at)
    }
  }
  return { walls, nodes }
}

/** Points to the left of someone walking along the line. */
export function lineNormal(level: Level, line: Line): Point {
  const first = level.nodes[line.nodes[0] ?? '']
  const last = level.nodes[line.nodes.at(-1) ?? '']
  return first && last ? leftNormal(first, last) : { x: 0, y: 0 }
}

/**
 * Moves a line sideways. Walls that join it get longer or shorter but keep their direction, so a
 * right angle stays one. Only where walls of different directions meet do they turn.
 */
export function shiftLine(level: Level, line: Line, by: number): Moves {
  const normal = lineNormal(level, line)
  const moves: Moves = {}
  for (const id of line.nodes) {
    const node = level.nodes[id]
    if (!node) continue
    const joining = wallsAt(level, id)
      .filter((wallId) => !line.walls.includes(wallId))
      .map((wallId) => wallDirection(level, wallId))
    const [along] = joining
    const across = along ? dot(along, normal) : 0
    const slides =
      along && Math.abs(across) > MIN_ACROSS && joining.every((other) => parallel(other, along))
    moves[id] = slides ? add(node, along, by / across) : add(node, normal, by)
  }
  return moves
}

/** Makes a wall `by` longer at one end. What crosses it there moves along as a whole. */
export function stretchWall(level: Level, wallId: Id, end: End, by: number): Moves {
  const wall = level.walls[wallId]
  const moving = wall && level.nodes[wall[end]]
  const fixed = wall && level.nodes[wall[otherEnd(end)]]
  if (!moving || !fixed) return {}
  const outward = unit(fixed, moving)
  const moves = { [wall[end]]: add(moving, outward, by) }
  const crossing = wallsAt(level, wall[end]).filter(
    (id) => !parallel(wallDirection(level, id), outward),
  )
  if (!crossing[0]) return moves
  const line = straightLine(level, crossing[0])
  const across = dot(outward, lineNormal(level, line))
  const isOneLine = crossing.every((id) => line.walls.includes(id))
  if (!isOneLine || Math.abs(across) < MIN_ACROSS) return moves
  return { ...shiftLine(level, line, by * across), ...moves }
}

/** Joins each of these corners with another one in the same place. */
function joinCorners(level: Level, ids: Id[]) {
  for (const id of ids) {
    const node = level.nodes[id]
    if (!node) continue
    const same = Object.keys(level.nodes).find(
      (other) => other !== id && distance(level.nodes[other] as Point, node) < SAME_POINT,
    )
    if (!same) continue
    for (const wall of Object.values(level.walls)) {
      if (wall.from === id) wall.from = same
      if (wall.to === id) wall.to = same
    }
    delete level.nodes[id]
  }
}

/** Two walls between the same corners: keeps the one with more doors and windows. */
function removeDoubleWalls(level: Level) {
  const openings = (wallId: Id) =>
    Object.values(level.openings).filter((opening) => opening.wallId === wallId).length
  const seen = new Map<string, Id>()
  for (const [id, wall] of Object.entries(level.walls)) {
    if (wall.from === wall.to) {
      delete level.walls[id]
      continue
    }
    const key = [wall.from, wall.to].sort().join(' ')
    const other = seen.get(key)
    if (!other) seen.set(key, id)
    else if (openings(id) > openings(other)) {
      delete level.walls[other]
      seen.set(key, id)
    } else delete level.walls[id]
  }
}

/** Applies moves to a draft. Corners that land on another corner are joined with it. */
export function moveCorners(draft: Level, moves: Moves) {
  for (const [id, point] of Object.entries(moves)) {
    const node = draft.nodes[id]
    if (node && distance(node, point) > 1e-6) Object.assign(node, point)
  }
  const before = Object.keys(draft.nodes).length
  joinCorners(draft, Object.keys(moves))
  if (Object.keys(draft.nodes).length !== before) removeDoubleWalls(draft)
}

/**
 * The side to measure on a wall without a room: the shorter one, which is the inside of a corner.
 * From end to end with the wall on the right, as in the outline of a room.
 */
export function openSide({ left, right }: WallShape): [Point, Point] {
  return distance(...right) < distance(...left) - 0.01 ? [right[1], right[0]] : left
}

/** What a room shows as one wall: how long it is inside, and the piece at each end. */
export type InnerWall = { length: number; first: Id; last: Id; direction: Point }

/**
 * The stretch of wall a room has on this side, across pieces that only other rooms see as
 * separate. This is the length people measure.
 */
export function innerWall(
  level: Level,
  shapes: Record<Id, WallShape>,
  wallId: Id,
  side: Side,
): InnerWall | undefined {
  const room = Object.values(level.rooms).find(({ wallSides }) =>
    wallSides.some((entry) => entry.wallId === wallId && entry.side === side),
  )
  if (!room) return undefined
  const { wallSides } = room
  const start = wallSides.findIndex((entry) => entry.wallId === wallId && entry.side === side)
  /** Direction of a wall when going round the room. */
  const heading = (index: number) => {
    const entry = wallSides.at(index % wallSides.length)
    const along = entry ? wallDirection(level, entry.wallId) : { x: 0, y: 0 }
    return entry?.side === 'left' ? along : { x: -along.x, y: -along.y }
  }
  const direction = heading(start)
  const continues = (index: number) =>
    parallel(heading(index), direction) && dot(heading(index), direction) > 0
  let [first, last] = [start, start]
  while (last - first < wallSides.length - 1 && continues(last + 1)) last++
  while (last - first < wallSides.length - 1 && continues(first - 1)) first--
  const faceEnd = (index: number, which: 0 | 1) => {
    const entry = wallSides.at(index % wallSides.length)
    const shape = entry && shapes[entry.wallId]
    if (!shape) return undefined
    return entry.side === 'left' ? shape.left[which] : shape.right[which ? 0 : 1]
  }
  const [a, b] = [faceEnd(first, 0), faceEnd(last, 1)]
  const firstId = wallSides.at(first % wallSides.length)?.wallId
  const lastId = wallSides.at(last % wallSides.length)?.wallId
  if (!a || !b || !firstId || !lastId) return undefined
  return { length: dot(sub(b, a), direction), first: firstId, last: lastId, direction }
}

/** Makes the inner wall `length` long by moving its end that lies towards `outward`. */
export function resizeInnerWall(
  level: Level,
  inner: InnerWall,
  outward: Point,
  length: number,
): Moves {
  const wallId = dot(inner.direction, outward) > 0 ? inner.last : inner.first
  const end: End = dot(wallDirection(level, wallId), outward) > 0 ? 'to' : 'from'
  return stretchWall(level, wallId, end, length - inner.length)
}
