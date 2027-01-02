/** Keeps attached items in place when what they hang or stand on changes, in the same undo step. */
import type { Attachment, Id, Item, Level, Normalizer, Point, Vec3 } from '@/contracts'
import {
  carriersOf,
  halfOn,
  hangOnRun,
  type Pose,
  pose,
  samePoint,
  samePose,
  standOn,
  toLocal,
  withinHeight,
  withinRun,
} from './attach'
import { surfaceSpot, typeOf } from './items'
import { kitchensWithWalls } from './kitchens'
import { type Face, type Scene, sceneOf } from './scene'
import { add, clamp, dot, planOf, sub, tidy, turn } from './shapes'

/** An item moved further than this from its wall has left it. */
const OFF_THE_WALL = 200

type OnWall = Extract<Attachment, { kind: 'wall' }>
type OnItem = Extract<Attachment, { kind: 'item' }>

export const follow: Normalizer['run'] = (draft, { before, after, project }) => {
  const wallsChanged =
    before.walls !== after.walls || before.nodes !== after.nodes || before.rooms !== after.rooms
  if (!wallsChanged && before.items === after.items) return
  const follower = new Follower(
    before,
    after,
    wallsChanged,
    () => sceneOf(before, project.defaults),
    () => sceneOf(after, project.defaults),
  )
  if (wallsChanged) follower.moveKitchens()
  for (const [id, item] of Object.entries(after.items)) {
    const now = follower.resolve(id)
    const target = draft.items[id]
    if (now === item || !now || !target) continue
    if (!samePoint(now.position, item.position)) target.position = now.position
    if (now.rotationY !== item.rotationY) target.rotationY = now.rotationY
    if (now.attachedTo === item.attachedTo) continue
    if (now.attachedTo) target.attachedTo = now.attachedTo
    else delete target.attachedTo
  }
}

const detached = (item: Item): Item => {
  const { attachedTo: _, ...rest } = item
  return rest
}

const sameLink = (a: Attachment | undefined, b: Attachment | undefined) =>
  a === b || JSON.stringify(a) === JSON.stringify(b)

const sameSize = (a: Vec3, b: Vec3) => a.x === b.x && a.y === b.y && a.z === b.z

/** One edit. Items are worked out in the order in which they carry each other. */
class Follower {
  private done = new Map<Id, Item>()
  private busy = new Set<Id>()
  private circular = new Set<Id>()

  constructor(
    private before: Level,
    private after: Level,
    private wallsChanged: boolean,
    private sceneBefore: () => Scene,
    private scene: () => Scene,
  ) {
    // Things that stand on each other in a circle: one of them has to let go.
    for (const [id, item] of Object.entries(after.items)) {
      if (item.attachedTo?.kind !== 'item') continue
      const seen = new Set<Id>()
      let next: Id | undefined = id
      while (next !== undefined && !seen.has(next) && !this.circular.has(next)) {
        seen.add(next)
        const link: Attachment | undefined = after.items[next]?.attachedTo
        next = link?.kind === 'item' ? link.itemId : undefined
      }
      if (next === id) this.circular.add(id)
    }
  }

  /** Before everything else, so that what stands on a worktop finds it in its new place. */
  moveKitchens() {
    const walls = () => ({
      sceneBefore: this.sceneBefore(),
      scene: this.scene(),
      same: sameFace,
      now: (was: Face, u: number) => {
        const face = this.scene().face(was.wallId, was.side)
        if (face) return pieceAt(this.sameSpot(was, face, u))
        return this.wallInstead({ ...was, at: { x: u } })
      },
    })
    this.done = kitchensWithWalls(walls, this.before, this.after)
  }

  resolve(id: Id): Item | undefined {
    const known = this.done.get(id)
    const item = this.after.items[id]
    if (known || !item || this.busy.has(id)) return known ?? item
    this.busy.add(id)
    const result = this.work(id, item)
    this.busy.delete(id)
    this.done.set(id, result)
    return result
  }

  private work(id: Id, item: Item): Item {
    const was = this.before.items[id]
    const link = item.attachedTo
    if (this.circular.has(id)) return this.drop(id, item)
    if (link?.kind === 'item') {
      return this.after.items[link.itemId] ? this.onItem(id, item, was, link) : this.drop(id, item)
    }
    if (link?.kind === 'wall') return this.onWall(id, item, was, link)
    if (link?.kind === 'ceiling') return this.onCeiling(item, was, link.roomId)
    return was && samePose(was, item) ? this.left(id, item, was) : item
  }

  // --- on another item ---

  private onItem(id: Id, item: Item, was: Item | undefined, link: OnItem): Item {
    const base = this.resolve(link.itemId)
    if (!base) return item
    if (!was || !samePose(was, item) || !sameLink(was.attachedTo, link)) {
      // Placed, or moved together with what it stands on.
      if (samePose(standOn(base, link), item)) return item
      return this.movedOnItem(id, item, was, base, link)
    }
    const baseWas = this.before.items[link.itemId]
    if (!baseWas || (samePose(baseWas, base) && sameSize(baseWas.size, base.size))) return item
    const offset = rescale(link, baseWas.size, base.size, item.size)
    return {
      ...item,
      ...standOn(base, { offset, rotation: link.rotation }),
      attachedTo: samePoint(offset, link.offset) ? link : { ...link, offset },
    }
  }

  /** Moved by the user, so its position counts and the attachment adapts. */
  private movedOnItem(id: Id, item: Item, was: Item | undefined, base: Item, link: OnItem): Item {
    const offset = toLocal(base, item.position)
    if (Math.abs(offset.x) <= base.size.x / 2 && Math.abs(offset.z) <= base.size.z / 2) {
      const rotation = tidy(turn(item.rotationY - base.rotationY))
      return { ...item, attachedTo: { ...link, offset, rotation } }
    }
    const lifted = was && Math.abs(was.position.y - item.position.y) > 0.01
    return lifted ? detached(item) : this.drop(id, item)
  }

  /** Down onto the next surface below, otherwise the floor. */
  private drop(id: Id, item: Item): Item {
    let best: { id: Id; base: Item; top: number } | undefined
    for (const [otherId, other] of Object.entries(this.after.items)) {
      if (otherId === id || carriersOf(this.after.items, other.attachedTo).has(id)) continue
      // Skips most of them before working out where they are going to be.
      if (!other.attachedTo && !surfaceSpot(other, ...spotOf(item))) continue
      const base = this.resolve(otherId) as Item
      const spot = surfaceSpot(base, ...spotOf(item))
      if (!spot || spot.top > item.position.y + 1 || (best && spot.top <= best.top)) continue
      best = { id: otherId, base, top: spot.top }
    }
    const position = { ...item.position, y: best?.top ?? 0 }
    if (!best) return { ...detached(item), position }
    return {
      ...item,
      position,
      attachedTo: {
        kind: 'item',
        itemId: best.id,
        offset: toLocal(best.base, position),
        rotation: tidy(turn(item.rotationY - best.base.rotationY)),
      },
    }
  }

  // --- on a wall ---

  private onWall(id: Id, item: Item, was: Item | undefined, link: OnWall): Item {
    const face = this.scene().face(link.wallId, link.side)
    if (!was || !samePose(was, item) || !sameLink(was.attachedTo, link)) {
      if (face && samePose(hang(face, link, item), item)) {
        // Geometry links it to another piece when it splits a wall: the new wall may be in its way.
        const split = was && samePose(was, item) && this.wallsChanged
        return split ? settleOnWall(item, face, link.at.x, link.at.y) : item
      }
      return this.movedOnWall(item, face)
    }
    if (!face) return this.left(id, item, was)
    if (!this.wallsChanged && sameSize(was.size, item.size)) return item
    const faceWas = this.sceneBefore().face(link.wallId, link.side)
    if (!faceWas) return item
    if (sameSize(was.size, item.size) && sameFace(faceWas, face)) return item

    const spot = pieceAt(this.sameSpot(faceWas, face, link.at.x))
    return settleOnWall(item, spot.face, spot.u, link.at.y)
  }

  /**
   * Where a place on a wall is after the wall changed: at the same distance from the end that
   * stayed. Pieces that were split off in this edit still count as the same wall.
   */
  private sameSpot(was: Face, now: Face, u: number): { start: Face; along: number } {
    const isNew = (face: Face | undefined) => face && !this.before.walls[face.wallId]
    let start = now
    while (start.previous && isNew(start.previous)) start = start.previous
    let length = start.length
    let last = start
    while (last.next && (isNew(last.next) || last.next === now)) {
      last = last.next
      length += last.length
    }
    const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 1
    const end = (face: Face) => add(face.origin, face.along, face.length)
    if (near(was.origin, start.origin)) return { start, along: u }
    if (near(end(was), end(last))) return { start, along: length - (was.length - u) }
    if (Math.abs(length - was.length) < 1) return { start, along: u }
    return { start, along: (u * length) / was.length }
  }

  /** Moved by the user: along its wall, to another one, or away from walls. */
  private movedOnWall(item: Item, own: Face | undefined): Item {
    let best: { face: Face; u: number; away: number } | undefined
    for (const face of this.scene().faces) {
      const from = sub(planOf(item.position), face.origin)
      const u = dot(from, face.along)
      const gap = Math.abs(dot(from, face.normal) - face.half - item.size.z / 2)
      const beside = Math.max(0, face.start - u, u - face.end)
      const away = gap + beside
      if (away > OFF_THE_WALL) continue
      // Another wall has to be clearly nearer.
      const rank = away - (own && face.run === own.run ? OFF_THE_WALL / 2 : 0)
      if (!best || rank < best.away) best = { face, u, away: rank }
    }
    return best ? settleOnWall(item, best.face, best.u, item.position.y) : detached(item)
  }

  // --- on a ceiling ---

  private onCeiling(item: Item, was: Item | undefined, roomId: Id): Item {
    const at = planOf(item.position)
    const room = this.after.rooms[roomId]
    const height = room && Math.max(0, room.ceilingHeight - item.size.y)
    const hangs = height !== undefined && Math.abs(item.position.y - height) <= 0.01
    const relinked = !was || !sameLink(was.attachedTo, item.attachedTo)
    const unmoved = was && samePose(was, item)
    if (relinked && hangs) return item
    if (unmoved && !this.wallsChanged && sameSize(was.size, item.size)) return item

    const sideways =
      !was || was.position.x !== item.position.x || was.position.z !== item.position.z
    // The attachment can't say "a bit below the ceiling", so a lowered item is on its own.
    if (!unmoved && !sideways && !hangs && sameSize(was.size, item.size)) return detached(item)

    const found = this.scene().roomAt(at)
    const id = !sideways && room && this.stays(roomId, found, at) ? roomId : found
    const ceiling = id === undefined ? undefined : this.after.rooms[id]?.ceilingHeight
    if (id === undefined || ceiling === undefined) return detached(item)
    return {
      ...item,
      ...pose(at, Math.max(0, ceiling - item.size.y), item.rotationY),
      attachedTo: id === roomId ? item.attachedTo : { kind: 'ceiling', roomId: id },
    }
  }

  /** An item that wasn't moved keeps its room, unless this edit put it in another one. */
  private stays(roomId: Id, found: Id | undefined, at: Point): boolean {
    return found === undefined || found === roomId || found === this.sceneBefore().roomAt(at)
  }

  // --- after losing what it was attached to ---

  private left(id: Id, item: Item, was: Item): Item {
    const link = was.attachedTo
    if (link?.kind === 'item' && !this.after.items[link.itemId]) return this.drop(id, item)
    if (link?.kind === 'wall' && !this.scene().face(link.wallId, link.side)) {
      const face = this.wallInstead(link)
      return face ? settleOnWall(item, face.face, face.u, link.at.y) : this.drop(id, item)
    }
    // A lamp keeps its place while its room is open, and is attached again when it is closed.
    if (this.wallsChanged && !item.attachedTo && typeOf(item)?.mount === 'ceiling') {
      const at = planOf(item.position)
      const roomId = this.scene().roomAt(at)
      const room = roomId === undefined ? undefined : this.after.rooms[roomId]
      if (roomId !== undefined && room && this.sceneBefore().roomAt(at) === undefined) {
        return {
          ...item,
          ...pose(at, Math.max(0, room.ceilingHeight - item.size.y), item.rotationY),
          attachedTo: { kind: 'ceiling', roomId },
        }
      }
    }
    return item
  }

  /** When walls were merged, the one that took the place of the wall that is gone. */
  private wallInstead(
    link: Pick<OnWall, 'wallId' | 'side'> & { at: { x: number } },
  ): { face: Face; u: number } | undefined {
    const was = this.sceneBefore().face(link.wallId, link.side)
    if (!was) return undefined
    const at = add(was.origin, was.along, link.at.x)
    for (const face of this.scene().faces) {
      if (dot(face.normal, was.normal) < 0.9999) continue
      const from = sub(at, face.origin)
      const u = dot(from, face.along)
      if (Math.abs(dot(from, face.normal)) < 1 && u >= 0 && u <= face.length) return { face, u }
    }
    return undefined
  }
}

/** The wall may have been split: then it is the piece that is there now. */
function pieceAt({ start, along }: { start: Face; along: number }): { face: Face; u: number } {
  let face = start
  let u = along
  while (face.next && u > face.length) {
    u -= face.length
    face = face.next
  }
  return { face, u }
}

const spotOf = (item: Item) => [item.position, item.size, item.rotationY] as const

const hang = (face: Face, { at }: OnWall, item: Item): Pose =>
  hangOnRun(face.run, face.offset + at.x, at.y, item.size.z)

/** Hangs it on the wall, inside its length and height. */
function settleOnWall(item: Item, face: Face, u: number, bottom: number): Item {
  const along = withinRun(face.run, face.offset + u, item.size.x)
  const height = withinHeight(face.run.height, bottom, item.size.y)
  return { ...item, ...hangOnRun(face.run, along, height, item.size.z) }
}

/** Whether an item on this side would stay exactly where it is. */
const sameFace = (a: Face, b: Face) => {
  const same = (x: number, y: number) => Math.abs(x - y) < 0.01
  return (
    same(a.origin.x, b.origin.x) &&
    same(a.origin.y, b.origin.y) &&
    same(a.along.x * a.length, b.along.x * b.length) &&
    same(a.along.y * a.length, b.along.y * b.length) &&
    same(a.half, b.half) &&
    same(a.run.start - a.offset, b.run.start - b.offset) &&
    same(a.run.end - a.offset, b.run.end - b.offset) &&
    same(a.height, b.height)
  )
}

/** Keeps its relative place on something that was resized, and doesn't stick out more than before. */
function rescale({ offset, rotation }: OnItem, was: Vec3, now: Vec3, size: Vec3): Vec3 {
  const half = halfOn(size, rotation)
  const along = (at: number, old: number, length: number, mine: number) => {
    if (old === length) return at
    const limit = Math.max(0, length / 2 - mine)
    const scaled = (at * length) / old
    return tidy(Math.abs(at) > old / 2 - mine ? scaled : clamp(scaled, -limit, limit))
  }
  return {
    x: along(offset.x, was.x, now.x, half.x),
    y: Math.abs(offset.y - was.y) <= 1 ? now.y : tidy((offset.y * now.y) / was.y),
    z: along(offset.z, was.z, now.z, half.y),
  }
}
