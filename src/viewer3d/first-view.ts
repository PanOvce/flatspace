/** Where the 3D view opens: the picture somebody would take to show the room. */
import {
  type CameraPose,
  type Id,
  type Level,
  type Point,
  type RoomShape,
  toDegrees,
  toRadians,
} from '@/contracts'
import { service } from '@/core'
import { add, along, contains, distance, edges, segmentDistance, unit } from './plane'
import { footprint, obstacles, standingPlace, viewOfRoom } from './spots'

/** Places tried along each side of the room, and directions tried from each place. */
const GRID = 8
const DIRECTIONS = 40
/** Half the width of the picture in degrees, a little less than on a wide screen. */
const HALF_VIEW = 40
const RAYS = 9
/** In millimetres. Anything nearer than this fills the picture. */
const TOO_NEAR = 2300
const BEST_NEAR = 1800
const BEST_FAR = 5000
const FAR = 7000
/** A furnished room is shown before an empty one that is up to this many times as large. */
const FURNISHED = 4
const PITCH = -11

type Sight = { at: Point; weight: number; item: boolean }

const roomOf = (level: Level, { position }: Level['items'][Id]) =>
  service('geometry').roomAt(level, { x: position.x, y: position.z })

/** Furniture and windows, with how much each of them adds to a picture. */
function sights(level: Level, { roomId }: RoomShape): Sight[] {
  const list: Sight[] = []
  for (const item of Object.values(level.items)) {
    if (roomOf(level, item) !== roomId) continue
    const { x, y, z } = item.size
    // Flat things such as rugs and pictures count too, small ones on a table hardly.
    const weight = Math.sqrt(Math.max(x * z, x * y, y * z)) / 1000
    list.push({ at: { x: item.position.x, y: item.position.z }, weight, item: true })
  }
  const sides = new Set(level.rooms[roomId]?.wallSides.map(({ wallId }) => wallId))
  for (const { kind, wallId, offset, width } of Object.values(level.openings)) {
    const wall = level.walls[wallId]
    const from = wall && level.nodes[wall.from]
    const to = wall && level.nodes[wall.to]
    if (kind !== 'window' || !sides.has(wallId) || !from || !to) continue
    const at = add(from, unit(from, to), offset + width / 2)
    list.push({ at, weight: 1.2, item: false })
  }
  return list
}

/** How far one can see from a point before the first edge. */
function reach(from: Point, direction: Point, blockers: readonly [Point, Point][]) {
  let far = FAR
  for (const [a, b] of blockers) {
    const edge = add(b, a, -1)
    const to = add(a, from, -1)
    const cross = direction.x * edge.y - direction.y * edge.x
    if (Math.abs(cross) < 1e-9) continue
    const t = (to.x * edge.y - to.y * edge.x) / cross
    const s = (to.x * direction.y - to.y * direction.x) / cross
    if (t > 0 && t < far && s >= 0 && s <= 1) far = t
  }
  return far
}

function bestRoom(level: Level): RoomShape | undefined {
  const furnished = new Set(Object.values(level.items).map((item) => roomOf(level, item)))
  const score = ({ roomId, area }: RoomShape) => area * (furnished.has(roomId) ? FURNISHED : 1)
  return Object.values(service('geometry').roomShapes(level)).sort((a, b) => score(b) - score(a))[0]
}

/** Free places all over the room. Places inside furniture move to the nearest free one. */
function places(level: Level, { roomId, outline, holes }: RoomShape, eyeHeight: number): Point[] {
  const xs = outline.map((p) => p.x)
  const ys = outline.map((p) => p.y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const walls = [outline, ...holes].flatMap(edges)
  const blocked = obstacles(level, eyeHeight)
  const clear = (p: Point, needed: number) =>
    contains(outline, p) &&
    !holes.some((hole) => contains(hole, p)) &&
    walls.every((wall) => segmentDistance(p, wall) >= needed) &&
    blocked.every(
      (path) =>
        !contains(path, p) && edges(path).every((edge) => segmentDistance(p, edge) >= needed),
    )
  const inset = 450
  const points: Point[] = []
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      points.push({
        x: left + inset + (i / (GRID - 1)) * Math.max(0, width - 2 * inset),
        y: top + inset + (j / (GRID - 1)) * Math.max(0, height - 2 * inset),
      })
    }
  }
  for (const needed of [400, 250]) {
    const free = points.filter((p) => clear(p, needed))
    if (free.length) return free
  }
  const middle = { x: left + width / 2, y: top + height / 2 }
  return [standingPlace(level, roomId, middle, eyeHeight)]
}

export function firstView(level: Level, eyeHeight: number): CameraPose | undefined {
  const room = bestRoom(level)
  if (!room) return undefined
  const plain = viewOfRoom(level, room.roomId, eyeHeight)
  if (!plain) return undefined
  const walls = [room.outline, ...room.holes].flatMap(edges)
  const inRoom = Object.values(level.items).filter((item) => roomOf(level, item) === room.roomId)
  // What stands in the way of a look at the room: higher than a table, and not above the head.
  const tall = inRoom.filter(
    ({ position, size }) => position.y < eyeHeight && position.y + size.y > 1000,
  )
  const near = inRoom.filter(({ position, size }) => position.y < 300 && size.y > 300)
  const columns = Object.values(level.columns).map(({ position, size, rotation }) =>
    footprint({
      position: { x: position.x, y: 0, z: position.y },
      size,
      rotationY: rotation,
    } as Level['items'][Id]),
  )
  const blockers = [...walls, ...[...tall.map(footprint), ...columns].flatMap(edges)]
  const close = [...blockers, ...near.map(footprint).flatMap(edges)]
  const targets = sights(level, room)
  // The start keeps a lone window or chair from deciding everything.
  const total = targets.reduce((sum, { weight }) => sum + weight, 2)

  let best = { point: { x: plain.position.x, y: plain.position.z }, yaw: plain.yaw, score: 0 }
  for (const point of places(level, room, eyeHeight)) {
    const seen = targets.filter(({ at }) => {
      const length = distance(point, at)
      // Things at a wall lie on its edge, so stop a little before them.
      return reach(point, unit(point, at), walls) >= length - 350
    })
    for (let i = 0; i < DIRECTIONS; i++) {
      const angle = (i / DIRECTIONS) * 2 * Math.PI
      const ahead = { x: Math.cos(angle), y: Math.sin(angle) }
      let depth = 0
      let crowded = 0
      for (let ray = 0; ray < RAYS; ray++) {
        const turn = angle + toRadians(HALF_VIEW * ((2 * ray) / (RAYS - 1) - 1))
        const direction = { x: Math.cos(turn), y: Math.sin(turn) }
        depth += reach(point, direction, blockers) / FAR / RAYS
        crowded += Math.max(0, 1 - reach(point, direction, close) / TOO_NEAR) / RAYS
      }
      let content = 0
      for (const { at, weight, item } of seen) {
        const length = distance(point, at)
        const off = Math.abs(
          toDegrees(Math.acos(Math.min(1, along(at, point, ahead) / Math.max(1, length)))),
        )
        if (off > HALF_VIEW) continue
        const size =
          length < BEST_NEAR ? length / BEST_NEAR : Math.min(1, (BEST_FAR / length) ** 0.7)
        // A window looks best at the side, where its light falls across the room.
        const place = item ? 1 - 0.5 * (off / HALF_VIEW) ** 2 : 0.5 + 0.5 * (off / HALF_VIEW)
        content += (weight / total) * size * place
      }
      const score = content + 1.2 * depth - 1.3 * crowded
      if (score > best.score) {
        best = { point, yaw: toDegrees(Math.atan2(-ahead.x, -ahead.y)), score }
      }
    }
  }
  const { point, yaw } = best
  return { position: { x: point.x, y: eyeHeight, z: point.y }, yaw, pitch: PITCH }
}
