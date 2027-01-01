/** STAND-IN (package A): rooms from closed walls. Doesn't know rooms inside rooms yet. */
import {
  type Id,
  type Level,
  leftNormal,
  type Point,
  type Room,
  type RoomShape,
  type Side,
} from '@/contracts'
import { add, contains, intersect, project, signedArea, unit } from './vector'

type WallSide = Room['wallSides'][number]
type Edge = { a: Point; b: Point; half: number }

function edgeOf(level: Level, { wallId, side }: WallSide): Edge | undefined {
  const wall = level.walls[wallId]
  const from = wall && level.nodes[wall.from]
  const to = wall && level.nodes[wall.to]
  if (!from || !to) return undefined
  const half = wall.thickness / 2
  return side === 'left' ? { a: from, b: to, half } : { a: to, b: from, half }
}

/** Closed outlines made by the walls, each with the enclosed space on its left. */
export function findFaces(level: Level): { wallSides: WallSide[]; area: number }[] {
  type Half = { from: Id; to: Id; angle: number; side: WallSide }
  const out = new Map<Id, Half[]>()
  for (const [wallId, wall] of Object.entries(level.walls)) {
    const a = level.nodes[wall.from]
    const b = level.nodes[wall.to]
    if (!a || !b) continue
    const add = (from: Id, to: Id, p: Point, q: Point, side: Side) => {
      const angle = Math.atan2(q.y - p.y, q.x - p.x)
      out.set(from, [...(out.get(from) ?? []), { from, to, angle, side: { wallId, side } }])
    }
    add(wall.from, wall.to, a, b, 'left')
    add(wall.to, wall.from, b, a, 'right')
  }
  for (const halves of out.values()) halves.sort((a, b) => a.angle - b.angle)

  const visited = new Set<Half>()
  const faces: { wallSides: WallSide[]; area: number }[] = []
  for (const start of [...out.values()].flat()) {
    const loop: Half[] = []
    let half: Half | undefined = start
    while (half && !visited.has(half)) {
      visited.add(half)
      loop.push(half)
      const here: Half = half
      const around: Half[] = out.get(here.to) ?? []
      const back = around.findIndex((h) => h.side.wallId === here.side.wallId)
      half = around[(back + 1) % around.length]
    }
    const area = signedArea(loop.map((h) => level.nodes[h.from] as Point))
    if (loop.length > 2 && area > 1) faces.push({ wallSides: loop.map((h) => h.side), area })
  }
  return faces
}

/** Moves every edge inwards by half its wall's thickness. */
function inset(edges: Edge[]): Point[] {
  return edges.flatMap((edge, i) => {
    const previous = edges[(i + edges.length - 1) % edges.length] as Edge
    const before = add(edge.a, leftNormal(previous.a, previous.b), previous.half)
    const after = add(edge.a, leftNormal(edge.a, edge.b), edge.half)
    const corner = intersect(before, unit(previous.a, previous.b), after, unit(edge.a, edge.b))
    if (corner) return [corner]
    return Math.hypot(before.x - after.x, before.y - after.y) < 1 ? [after] : [before, after]
  })
}

function innerPoint(outline: Point[]): Point {
  const sum = outline.reduce((total, p) => add(total, p), { x: 0, y: 0 })
  const middle = { x: sum.x / outline.length, y: sum.y / outline.length }
  if (contains(outline, middle)) return middle
  // Halfway through the widest horizontal stretch at a few heights.
  let best = { point: middle, width: 0 }
  const ys = outline.map((p) => p.y)
  const top = Math.min(...ys)
  const bottom = Math.max(...ys)
  for (const part of [0.25, 0.4, 0.5, 0.6, 0.75]) {
    const y = top + (bottom - top) * part
    const crossings = outline
      .flatMap((a, i) => {
        const b = outline[(i + 1) % outline.length] as Point
        return a.y > y !== b.y > y ? [a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)] : []
      })
      .sort((a, b) => a - b)
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const [x1 = 0, x2 = 0] = crossings.slice(i, i + 2)
      if (x2 - x1 > best.width) best = { point: { x: (x1 + x2) / 2, y }, width: x2 - x1 }
    }
  }
  return best.point
}

export function roomShapes(level: Level): Record<Id, RoomShape> {
  const shapes: Record<Id, RoomShape> = {}
  for (const [roomId, room] of Object.entries(level.rooms)) {
    const edges = room.wallSides.flatMap((side) => edgeOf(level, side) ?? [])
    if (edges.length < 3) continue
    const outline = inset(edges)
    shapes[roomId] = {
      roomId,
      outline,
      holes: [],
      area: Math.max(0, signedArea(outline)),
      centre: innerPoint(outline),
    }
  }
  return shapes
}

/** Splits walls where the end of another wall touches them. */
export function splitWalls(draft: Level, after: Level, createId: () => Id): void {
  for (const nodeId of Object.keys(after.nodes)) {
    const node = after.nodes[nodeId] as Point
    for (const wallId of Object.keys(draft.walls)) {
      const wall = draft.walls[wallId]
      if (!wall || wall.from === nodeId || wall.to === nodeId) continue
      const a = draft.nodes[wall.from]
      const b = draft.nodes[wall.to]
      if (!a || !b) continue
      const hit = project(node, a, b)
      if (hit.distance > 1 || hit.along < 1 || hit.along > hit.length - 1) continue
      const rest = createId()
      draft.walls[rest] = { ...structuredCopy(wall), from: nodeId }
      wall.to = nodeId
      for (const opening of Object.values(draft.openings)) {
        if (opening.wallId === wallId && opening.offset >= hit.along) {
          opening.wallId = rest
          opening.offset -= hit.along
        }
      }
    }
  }
}

const structuredCopy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Keeps rooms, with their name and floor, in step with the walls around them. */
export function matchRooms(
  draft: Level,
  after: Level,
  createRoom: (like: Room | undefined, wallSides: WallSide[]) => { id: Id; room: Room },
): void {
  const key = (side: WallSide) => `${side.wallId}:${side.side}`
  const faces = findFaces(after)
  const rooms = Object.entries(after.rooms)
  const pairs = faces
    .flatMap((face) => {
      const sides = new Set(face.wallSides.map(key))
      return rooms.map(([id, room]) => ({
        id,
        face,
        shared: room.wallSides.filter((side) => sides.has(key(side))).length,
      }))
    })
    .filter((pair) => pair.shared > 0)
    .sort((a, b) => b.shared - a.shared || b.face.area - a.face.area)

  const faceOfRoom = new Map<Id, (typeof faces)[number]>()
  const taken = new Set<(typeof faces)[number]>()
  for (const { id, face } of pairs) {
    if (faceOfRoom.has(id) || taken.has(face)) continue
    faceOfRoom.set(id, face)
    taken.add(face)
  }
  for (const [id, room] of rooms) {
    const face = faceOfRoom.get(id)
    const target = draft.rooms[id]
    if (!face || !target) delete draft.rooms[id]
    else if (face.wallSides.map(key).join() !== room.wallSides.map(key).join()) {
      target.wallSides = face.wallSides
    }
  }
  for (const face of faces) {
    if (taken.has(face)) continue
    const like = pairs.find((pair) => pair.face === face)
    const { id, room } = createRoom(like && after.rooms[like.id], face.wallSides)
    draft.rooms[id] = room
  }
}
