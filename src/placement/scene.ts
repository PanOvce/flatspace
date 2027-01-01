/** What placing needs to know about walls, prepared once for every version of the flat. */
import {
  type Column,
  type Defaults,
  type Id,
  type Level,
  leftNormal,
  type Point,
  type Side,
  type WallShape,
} from '@/contracts'
import { service } from '@/core'
import { add, type Body, distance, dot, footprint, sub, TOUCH } from './shapes'

/** One side of a wall, in the wall side coordinates of the conventions. */
export type Face = {
  wallId: Id
  side: Side
  /** The node where u is 0. */
  origin: Point
  /** The way u grows. */
  along: Point
  /** Out of the wall, into the room. */
  normal: Point
  /** From the centre line to this side. */
  half: number
  /** Between the two nodes. */
  length: number
  /** The visible part, in u. Corners make it shorter or longer than `length`. */
  start: number
  end: number
  /** Up to the ceiling of the room on this side, or the top of a lower wall. */
  height: number
  /** The room on this side. */
  roomId?: Id
  /** Parts of the wall that are there, in u. */
  solid: { start: number; end: number; bottom: number; top: number }[]
  run: Run
  /** Position in the run is u plus this. */
  offset: number
  /** Next wall in a straight line, whatever joins in between. */
  next?: Face
  previous?: Face
}

/**
 * Faces that look like one wall. Walls are split wherever another one joins, also on the far
 * side, and nobody wants a picture to stop at an invisible seam.
 */
export type Run = {
  faces: Face[]
  start: number
  end: number
  height: number
  openings: { start: number; end: number; bottom: number; top: number }[]
}

export type Solid = Body & {
  /** For walls: the `from` node, the directions to the left and to `to`, and this piece. */
  wall?: { id: Id; origin: Point; left: Point; along: Point; start: number; end: number }
}

export type Scene = {
  /** A level with these walls. Asking geometry about it again is free. */
  level: Level
  defaults: Defaults
  faces: Face[]
  /** What is solid somewhere between two heights: walls without their openings, and columns. */
  solids(bottom: number, top: number): Solid[]
  /** Walls as if they had no openings, and columns. */
  barriers: Solid[]
  face(wallId: Id, side: Side): Face | undefined
  ceilingAt(point: Point): number | undefined
  roomAt(point: Point): Id | undefined
}

const SEAM = 2
const PARALLEL = 1 - 1e-6

/** The last few are enough: the level before and after an edit, and the one being dragged in. */
const recent: Scene[] = []

/** Moving items doesn't change the walls, so this stays the same object while dragging one. */
export function sceneOf(level: Level, defaults: Defaults): Scene {
  const index = recent.findIndex(
    (scene) =>
      scene.level.walls === level.walls &&
      scene.level.nodes === level.nodes &&
      scene.level.openings === level.openings &&
      scene.level.rooms === level.rooms &&
      scene.level.columns === level.columns &&
      scene.defaults.wallHeight === defaults.wallHeight &&
      scene.defaults.wallThickness === defaults.wallThickness,
  )
  const scene = recent.splice(index < 0 ? recent.length : index, 1)[0] ?? build(level, defaults)
  recent.unshift(scene)
  recent.length = Math.min(recent.length, 4)
  return scene
}

function build(level: Level, defaults: Defaults): Scene {
  const geometry = service('geometry')
  const shapes = Object.values(geometry.wallShapes(level, defaults)).filter(
    (shape) => shape.length > 1 && level.walls[shape.wallId],
  )
  const roomAt = (point: Point) => geometry.roomAt(level, point)
  const roomOnSide = new Map<string, Id>()
  for (const [roomId, room] of Object.entries(level.rooms)) {
    for (const { wallId, side } of room.wallSides) roomOnSide.set(`${wallId}:${side}`, roomId)
  }
  const faces = shapes.flatMap((shape) =>
    (['left', 'right'] as const).map((side) => faceOf(shape, side, level, roomOnSide, roomAt)),
  )
  joinFaces(faces, level)
  const byKey = new Map(faces.map((face) => [`${face.wallId}:${face.side}`, face]))
  const columns = Object.values(level.columns).map(columnBody)
  const solids = new Map<string, Solid[]>()
  return {
    level,
    defaults,
    faces,
    solids(bottom, top) {
      const key = `${bottom}:${top}`
      let found = solids.get(key)
      if (!found) {
        found = [
          ...shapes.flatMap((shape) => wallBodies(shape, piecesBetween(shape.blocks, bottom, top))),
          ...columns.filter((column) => column.top > bottom + TOUCH),
        ]
        if (solids.size > 30) solids.clear()
        solids.set(key, found)
      }
      return found
    },
    barriers: [
      ...shapes.flatMap((shape) =>
        wallBodies(shape, [{ start: 0, end: shape.length, bottom: 0, top: shape.height }]),
      ),
      ...columns,
    ],
    face: (wallId, side) => byKey.get(`${wallId}:${side}`),
    roomAt,
    ceilingAt(point) {
      const id = roomAt(point)
      return id === undefined ? undefined : level.rooms[id]?.ceilingHeight
    },
  }
}

/** The wall as something between these heights meets it: in one piece above and below a window. */
function piecesBetween(blocks: WallShape['blocks'], bottom: number, top: number) {
  const pieces: WallShape['blocks'] = []
  for (const block of [...blocks].sort((a, b) => a.start - b.start)) {
    if (Math.min(block.top, top) - Math.max(block.bottom, bottom) <= TOUCH) continue
    const last = pieces.at(-1)
    if (last && block.start <= last.end + TOUCH) {
      last.end = Math.max(last.end, block.end)
      last.bottom = Math.min(last.bottom, block.bottom)
      last.top = Math.max(last.top, block.top)
    } else pieces.push({ ...block })
  }
  return pieces
}

const columnBody = ({ position, size, rotation }: Column): Solid => ({
  outline: footprint(position, size, rotation),
  bottom: 0,
  top: size.y,
})

function faceOf(
  shape: WallShape,
  side: Side,
  level: Level,
  roomOnSide: Map<string, Id>,
  roomAt: (point: Point) => Id | undefined,
): Face {
  const [from, to] = shape.ends
  const [origin, far] = side === 'right' ? [from, to] : [to, from]
  const left = leftNormal(from, to)
  const normal = side === 'left' ? left : { x: -left.x, y: -left.y }
  const along = { x: (far.x - origin.x) / shape.length, y: (far.y - origin.y) / shape.length }
  const ends = shape[side].map((point) => dot(sub(point, origin), along))
  const [start, end] = [Math.min(...ends), Math.max(...ends)]
  const half = (level.walls[shape.wallId]?.thickness ?? 0) / 2
  const middle = add(add(origin, along, (start + end) / 2), normal, half + 10)
  const roomId = roomOnSide.get(`${shape.wallId}:${side}`) ?? roomAt(middle)
  const ceiling = (roomId !== undefined && level.rooms[roomId]?.ceilingHeight) || shape.height
  const face: Face = {
    wallId: shape.wallId,
    side,
    origin,
    along,
    normal,
    half,
    length: shape.length,
    start,
    end,
    height: Math.min(shape.height, ceiling),
    roomId,
    solid: shape.blocks.map(({ start, end, bottom, top }) => ({
      ...(side === 'right'
        ? { start, end }
        : { start: shape.length - end, end: shape.length - start }),
      bottom,
      top,
    })),
    run: { faces: [], start, end, height: 0, openings: [] },
    offset: 0,
  }
  return face
}

/** Finds what continues in a straight line, as walls (`next`) and as visible faces (`run`). */
function joinFaces(faces: Face[], level: Level) {
  const point = (face: Face, u: number) =>
    add(add(face.origin, face.along, u), face.normal, face.half)
  const visible = new Map<Face, Face>()
  const continued = new Set<Face>()
  for (const face of faces) {
    const end = add(face.origin, face.along, face.length)
    for (const other of faces) {
      if (other === face || other.previous || dot(face.normal, other.normal) < PARALLEL) continue
      if (distance(end, other.origin) > SEAM) continue
      face.next = other
      other.previous = face
      if (
        distance(point(face, face.end), point(other, other.start)) <= SEAM &&
        Math.abs(face.height - other.height) <= SEAM
      ) {
        visible.set(face, other)
        continued.add(other)
      }
      break
    }
  }
  for (const first of faces) {
    if (continued.has(first)) continue
    const run: Run = { faces: [], start: first.start, end: 0, height: first.height, openings: [] }
    for (let face: Face | undefined = first; face; face = visible.get(face)) {
      face.run = run
      face.offset = dot(sub(face.origin, first.origin), first.along)
      run.faces.push(face)
      run.end = face.offset + face.end
      for (const opening of Object.values(level.openings)) {
        if (opening.wallId !== face.wallId) continue
        const near =
          face.side === 'right' ? opening.offset : face.length - opening.offset - opening.width
        run.openings.push({
          start: face.offset + near,
          end: face.offset + near + opening.width,
          bottom: opening.sill,
          top: opening.sill + opening.height,
        })
      }
    }
  }
}

function wallBodies(shape: WallShape, blocks: WallShape['blocks']): Solid[] {
  const [from, to] = shape.ends
  const left = leftNormal(from, to)
  const along = { x: (to.x - from.x) / shape.length, y: (to.y - from.y) / shape.length }
  /** The point on a face at a distance from `from`, where the outermost blocks fill the corner. */
  const at = ([a, b]: [Point, Point], x: number, end: 0 | 1) => {
    const low = dot(sub(a, from), along)
    const high = dot(sub(b, from), along)
    if (end === 0 ? x < 1 : x > shape.length - 1) return end === 0 ? a : b
    return add(a, along, Math.min(Math.max(x, low), high) - low)
  }
  return blocks.map(({ start, end, bottom, top }) => ({
    outline: [
      at(shape.left, start, 0),
      at(shape.left, end, 1),
      at(shape.right, end, 1),
      at(shape.right, start, 0),
    ],
    bottom,
    top,
    wall: { id: shape.wallId, origin: from, left, along, start, end },
  }))
}
