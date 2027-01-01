/** Keeps rooms, with their name and finishes, in step with the walls around them. */
import type { Id, Level, Room } from '@/contracts'
import { type FloorPlan, floorPlan, MIN_FLOOR } from './floor-plan'
import { type Face, sideKey, type WallSide } from './graph'
import { faceOfRoom } from './rooms'
import type { Lineage } from './tidy-walls'
import { contains } from './vector'

/**
 * Returns the new rooms, or the same object when nothing changed.
 *
 * Every space first gets a parent: the old room that owned most of its walls by length, then the
 * larger one. Of the spaces with the same parent, the largest is that room. So a wall can be moved
 * anywhere without rooms swapping names, and a split always leaves the name in the larger part.
 */
export function matchRooms(
  level: Level,
  before: Level,
  lineage: Lineage,
  createRoom: (like: Room | undefined, wallSides: WallSide[]) => [Id, Room],
): Record<Id, Room> {
  const plan = floorPlan(level)
  const faces = plan.faces.filter((face) => plan.floorOf(face).area >= MIN_FLOOR)
  const old = oldRooms(level, before)
  const owners = new Map<string, OldRoom>()
  for (const room of old) for (const side of room.room.wallSides) owners.set(sideKey(side), room)

  const shares = new Map<Face, Map<OldRoom, number>>()
  for (const face of faces) {
    const share = new Map<OldRoom, number>()
    for (const half of face.halves) {
      const key = sideKey(half)
      const parents = new Set(
        [...(lineage.get(key) ?? [key])].flatMap((name) => owners.get(name) ?? []),
      )
      for (const parent of parents) share.set(parent, (share.get(parent) ?? 0) + half.length)
    }
    shares.set(face, share)
  }
  const better = (a: [OldRoom, number], b: [OldRoom, number]) =>
    Math.round(b[1]) - Math.round(a[1]) || b[0].area - a[0].area
  const parentOf = (face: Face): OldRoom | undefined => {
    const [best] = [...(shares.get(face) ?? [])].sort(better)
    if (best) return best[0]
    // Only new walls: the room it was built in, such as a cabin in the middle of a hall.
    const middle = plan.floorOf(face).outline[0]
    return old
      .filter((room) => middle && room.face && contains(room.face.points, middle))
      .sort((a, b) => a.area - b.area)[0]
  }

  const parents = new Map(faces.map((face) => [face, parentOf(face)]))
  const taken = new Map<Face, OldRoom>()
  const placed = new Set<OldRoom>()
  const take = (face: Face, room: OldRoom) => {
    if (taken.has(face) || placed.has(room)) return
    taken.set(face, room)
    placed.add(room)
  }
  const bySize = faces.toSorted((a, b) => b.area - a.area)
  for (const face of bySize) {
    const parent = parents.get(face)
    if (parent && shares.get(face)?.has(parent)) take(face, parent)
  }
  // Rooms that lost out may still fit a space nobody took.
  for (const face of bySize) {
    for (const [room] of [...(shares.get(face) ?? [])].sort(better)) take(face, room)
  }
  for (const face of bySize) {
    const parent = parents.get(face)
    if (parent) take(face, parent)
  }

  const rooms: Record<Id, Room> = {}
  const faceOf = new Map([...taken].map(([face, room]) => [room.id, face]))
  let changed = false
  for (const [id, room] of Object.entries(level.rooms)) {
    const face = faceOf.get(id)
    if (!face) {
      changed = true
    } else if (sameLoop(face, room.wallSides)) {
      rooms[id] = room
    } else {
      rooms[id] = { ...room, wallSides: wallSidesOf(face) }
      changed = true
    }
  }
  for (const face of faces) {
    if (taken.has(face)) continue
    const [id, room] = createRoom(parents.get(face)?.room, wallSidesOf(face))
    rooms[id] = room
    changed = true
  }
  return changed ? rooms : level.rooms
}

type OldRoom = { id: Id; room: Room; face: Face | undefined; area: number }

function oldRooms(level: Level, before: Level): OldRoom[] {
  const plan: FloorPlan = floorPlan(before)
  return Object.entries(level.rooms).map(([id, room]) => {
    const face = faceOfRoom(plan, before.rooms[id] ?? room)
    return { id, room, face, area: face?.area ?? 0 }
  })
}

const wallSidesOf = (face: Face): WallSide[] =>
  face.halves.map(({ wallId, side }) => ({ wallId, side }))

/** The same walls in the same order, wherever the list starts. */
function sameLoop(face: Face, wallSides: WallSide[]): boolean {
  const count = face.halves.length
  if (count !== wallSides.length) return false
  const first = sideKey(wallSides[0] as WallSide)
  const start = face.halves.findIndex((half) => sideKey(half) === first)
  return (
    start >= 0 &&
    wallSides.every(
      (side, i) => sideKey(side) === sideKey(face.halves[(start + i) % count] as WallSide),
    )
  )
}

/** Lamps hang on the ceiling above them, also after their room was split or merged. */
export function followCeilings(level: Level, before: Level): Level['items'] {
  const plan = floorPlan(level)
  const places = Object.entries(level.rooms).flatMap(([id, room]) => {
    const face = faceOfRoom(plan, room)
    return face ? [{ id, face }] : []
  })
  let items = level.items
  for (const [itemId, item] of Object.entries(level.items)) {
    if (item.attachedTo?.kind !== 'ceiling') continue
    const { roomId } = item.attachedTo
    if (before.rooms[roomId]?.wallSides === level.rooms[roomId]?.wallSides) continue
    const point = { x: item.position.x, y: item.position.z }
    const home = places
      .filter(({ face }) => contains(face.points, point))
      .sort((a, b) => a.face.area - b.face.area)[0]
    if (!home || home.id === roomId) continue
    if (items === level.items) items = { ...items }
    items[itemId] = { ...item, attachedTo: { kind: 'ceiling', roomId: home.id } }
  }
  return items
}
