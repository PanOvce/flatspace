/** The flat as light sees it: rooms, and walls with gaps. Plan positions in metres, as (x, z). */
import {
  type Defaults,
  type GeometryService,
  type Id,
  type Level,
  leftNormal,
  type Opening,
  type Point,
  toMetres,
} from '@/contracts'

type P = { x: number; z: number }
export type Spot = P & { y: number }

/** A part of a wall that light passes through. `start` and `end` are along the centre line. */
export type Gap = { id: Id; start: number; end: number; bottom: number; top: number }

export type Barrier = {
  from: P
  to: P
  /** Unit vector along the wall, and the one to its left. */
  along: P
  left: P
  length: number
  height: number
  half: number
  gaps: Gap[]
  /** Room on each side, as an index in `rooms`, or -1 for outside. */
  leftRoom: number
  rightRoom: number
}

export type SpaceRoom = {
  id: Id
  /** The outline, followed by holes. */
  rings: P[][]
  /** What the outline covers, to skip most rooms quickly. */
  box: { from: P; to: P }
  area: number
  height: number
  /** Floor, ceiling and walls, in square metres. */
  surface: number
}

export type Space = { rooms: SpaceRoom[]; barriers: Barrier[]; height: number }

const metres = (p: Point): P => ({ x: toMetres(p.x), z: toMetres(p.y) })

function inRing(ring: P[], { x, z }: P) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as P
    const b = ring[j] as P
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside
  }
  return inside
}

const inBox = ({ box: { from, to } }: SpaceRoom, { x, z }: P) =>
  x >= from.x && x <= to.x && z >= from.z && z <= to.z

export const inRoom = (room: SpaceRoom, p: P) =>
  inBox(room, p) && room.rings.every((ring, i) => inRing(ring, p) === (i === 0))

/** Index of the smallest room around a point, because a room can stand inside another. */
export function roomAt(rooms: SpaceRoom[], p: P): number {
  let found = -1
  rooms.forEach((room, i) => {
    if (inRoom(room, p) && room.area < (rooms[found]?.area ?? Infinity)) found = i
  })
  return found
}

const letsLightIn = (opening: Opening, id: Id, openDoors: Record<Id, boolean>) =>
  opening.kind !== 'door' || !!openDoors[id]

export function buildSpace(
  level: Level,
  defaults: Defaults,
  geometry: Pick<GeometryService, 'wallShapes' | 'roomShapes'>,
  openDoors: Record<Id, boolean>,
): Space {
  const rooms = Object.values(geometry.roomShapes(level)).map((shape): SpaceRoom => {
    const rings = [shape.outline, ...shape.holes].map((ring) => ring.map(metres))
    const [xs, zs] = [rings[0]?.map((p) => p.x) ?? [], rings[0]?.map((p) => p.z) ?? []]
    const box = {
      from: { x: Math.min(...xs), z: Math.min(...zs) },
      to: { x: Math.max(...xs), z: Math.max(...zs) },
    }
    const height = toMetres(level.rooms[shape.roomId]?.ceilingHeight ?? defaults.wallHeight)
    const area = shape.area / 1e6
    let edges = 0
    for (const ring of rings) {
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length] as P
        edges += Math.hypot(q.x - p.x, q.z - p.z)
      })
    }
    return { id: shape.roomId, rings, box, area, height, surface: 2 * area + edges * height }
  })

  const openings = new Map<Id, [Id, Opening][]>()
  for (const entry of Object.entries(level.openings)) {
    const list = openings.get(entry[1].wallId)
    if (list) list.push(entry)
    else openings.set(entry[1].wallId, [entry])
  }
  const barriers = Object.values(geometry.wallShapes(level, defaults)).map((shape): Barrier => {
    const from = metres(shape.ends[0])
    const to = metres(shape.ends[1])
    const length = toMetres(shape.length) || 1e-6
    const height = toMetres(shape.height)
    const normal = leftNormal(...shape.ends)
    const left = { x: normal.x, z: normal.y }
    const half = toMetres(level.walls[shape.wallId]?.thickness ?? 0) / 2
    const gaps = (openings.get(shape.wallId) ?? [])
      .filter(([id, opening]) => letsLightIn(opening, id, openDoors))
      .map(([id, o]) => ({
        id,
        start: Math.max(0, toMetres(o.offset)),
        end: Math.min(length, toMetres(o.offset + o.width)),
        bottom: toMetres(o.sill),
        top: Math.min(height, toMetres(o.sill + o.height)),
      }))
      .filter((gap) => gap.end > gap.start && gap.top > gap.bottom)
    const side = (sign: 1 | -1) => {
      const reach = sign * (half + 0.03)
      return roomAt(rooms, {
        x: (from.x + to.x) / 2 + left.x * reach,
        z: (from.z + to.z) / 2 + left.z * reach,
      })
    }
    return {
      from,
      to,
      along: { x: (to.x - from.x) / length, z: (to.z - from.z) / length },
      left,
      length,
      height,
      half,
      gaps,
      leftRoom: side(1),
      rightRoom: side(-1),
    }
  })
  const height = Math.max(...rooms.map((r) => r.height), ...barriers.map((b) => b.height), 0.5)
  return { rooms, barriers, height }
}

/** Whether nothing but air, glass and open doors is between two points. */
export function sees(space: Space, p: Spot, q: Spot, except?: Barrier): boolean {
  const dx = q.x - p.x
  const dz = q.z - p.z
  for (const wall of space.barriers) {
    if (wall === except) continue
    const { from, along, left } = wall
    // Distances from the centre line; the same sign means both points are on one side.
    const a = (p.x - from.x) * left.x + (p.z - from.z) * left.z
    const b = (q.x - from.x) * left.x + (q.z - from.z) * left.z
    if (a * b >= 0) continue
    const t = a / (a - b)
    const s = (p.x + dx * t - from.x) * along.x + (p.z + dz * t - from.z) * along.z
    if (s < 0 || s > wall.length) continue
    const y = p.y + (q.y - p.y) * t
    if (y > wall.height) continue
    if (!wall.gaps.some((g) => s > g.start && s < g.end && y > g.bottom && y < g.top)) return false
  }
  return true
}

/**
 * The same answer as `sees`, for many places that look at one spot. Only walls within `reach` of
 * the spot count, so nothing may ask from further away.
 */
export class Sight {
  private walls: { wall: Barrier; side: number }[] = []

  constructor(
    space: Space,
    private spot: Spot,
    reach: number,
    except?: Barrier,
  ) {
    for (const wall of space.barriers) {
      if (wall === except) continue
      const { from, along, left, length } = wall
      const x = spot.x - from.x
      const z = spot.z - from.z
      const side = x * left.x + z * left.z
      const s = x * along.x + z * along.z
      if (Math.hypot(side, Math.max(0, -s, s - length)) > reach) continue
      this.walls.push({ wall, side })
    }
  }

  /** Sets `seen[i]` for every height above (x, z). Returns whether any of them sees the spot. */
  column(x: number, z: number, heights: readonly number[], seen: Uint8Array): boolean {
    const { walls, spot } = this
    const count = heights.length
    seen.fill(1, 0, count)
    let left = count
    for (let w = 0; w < walls.length; w++) {
      const entry = walls[w] as (typeof walls)[number]
      const { wall, side } = entry
      const { from, along, left: normal } = wall
      const a = (x - from.x) * normal.x + (z - from.z) * normal.z
      if (a * side >= 0) continue
      const t = a / (a - side)
      const s =
        (x + (spot.x - x) * t - from.x) * along.x + (z + (spot.z - z) * t - from.z) * along.z
      if (s < 0 || s > wall.length) continue
      for (let i = 0; i < count; i++) {
        if (!seen[i]) continue
        const height = heights[i] as number
        const y = height + (spot.y - height) * t
        if (y > wall.height) continue
        if (wall.gaps.some((g) => s > g.start && s < g.end && y > g.bottom && y < g.top)) continue
        seen[i] = 0
        left--
      }
      if (left) continue
      // The next place is often behind the same wall.
      walls[w] = walls[0] as (typeof walls)[number]
      walls[0] = entry
      return false
    }
    return true
  }
}
