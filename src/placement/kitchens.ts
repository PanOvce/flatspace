/** A kitchen moves with its wall in one piece: cabinets, worktops and appliances of a group. */
import type { Defaults, Id, Item, KitchenFit, Level, Point } from '@/contracts'
import { hangOnRun, type Pose, samePose, standOn, toLocal, withinHeight, withinRun } from './attach'
import { type Face, type Scene, sceneOf } from './scene'
import {
  add,
  axes,
  bodyOf,
  colliding,
  dot,
  facing,
  planOf,
  sameTurn,
  sub,
  TOUCH,
  tidy,
  turn,
} from './shapes'

export const isKitchen = ({ source }: Item) =>
  source.kind === 'catalogue' && source.typeId.startsWith('kitchen.')

/** Every group with a kitchen piece in it, with all its members. */
function kitchens(level: Level): Map<Id, [Id, Item][]> {
  const groups = new Map<Id, [Id, Item][]>()
  for (const { groupId, ...item } of Object.values(level.items)) {
    if (groupId && isKitchen(item)) groups.set(groupId, [])
  }
  if (!groups.size) return groups
  for (const entry of Object.entries(level.items)) {
    if (entry[1].groupId) groups.get(entry[1].groupId)?.push(entry)
  }
  return groups
}

type Spot = { face: Face; u: number }

/** The wall side that a piece has its back to, and where its middle is on it. */
function behind(scene: Scene, { position, rotationY, size }: Item): Spot | undefined {
  const { front } = axes(rotationY)
  for (const face of scene.faces) {
    if (dot(front, face.normal) < 1 - 1e-6) continue
    const from = sub(planOf(position), face.origin)
    const u = dot(from, face.along)
    const gap = dot(from, face.normal) - face.half - size.z / 2
    if (Math.abs(gap) < 1 && u >= face.start - 1 && u <= face.end + 1) return { face, u }
  }
  return undefined
}

/** The wall sides the kitchen stands at, the one with most pieces first. */
function legsOf(scene: Scene, pieces: Item[]): Face[] {
  const count = new Map<Face, number>()
  for (const piece of pieces) {
    const face = isKitchen(piece) && behind(scene, piece)?.face
    if (face) count.set(face, (count.get(face) ?? 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1]).map(([face]) => face)
}

const onFace = (face: Face, u: number) =>
  add(add(face.origin, face.along, u), face.normal, face.half)

const poseAt = (point: Point, face: Face): Pose => ({
  position: { x: point.x, y: 0, z: point.y },
  rotationY: facing(face.normal),
})

/** Where two wall sides meet, or would meet. */
function cornerOf(a: Face, b: Face): Point | undefined {
  const across = dot(a.along, b.normal)
  if (Math.abs(across) < 0.2) return undefined
  const start = onFace(a, 0)
  return add(start, a.along, dot(sub(onFace(b, 0), start), b.normal) / across)
}

export type Walls = {
  sceneBefore: Scene
  scene: Scene
  /** The same side after the edit, also when its wall was joined to another one. */
  now(was: Face, u: number): Spot | undefined
  /** Whether everything on this side would stay exactly where it is. */
  same(was: Face, now: Face): boolean
}

/** Where the pieces of kitchens are after walls changed. Without those that were moved by hand. */
export function kitchensWithWalls(walls: () => Walls, before: Level, after: Level): Map<Id, Item> {
  const result = new Map<Id, Item>()
  for (const members of kitchens(before).values()) {
    const there = members.flatMap(([id, was]) => {
      const item = after.items[id]
      return item ? [{ id, was, item }] : []
    })
    const untouched = there.every(
      ({ was, item }) =>
        samePose(was, item) &&
        was.groupId === item.groupId &&
        was.size.x === item.size.x &&
        was.size.z === item.size.z,
    )
    if (!untouched) continue
    const { sceneBefore, scene, now, same } = walls()
    const legs = legsOf(
      sceneBefore,
      there.map(({ was }) => was),
    )
    if (!legs.length) continue
    const stand = standAfter(
      legs,
      there.map(({ was }) => was),
      now,
      same,
    )
    for (const { id, was, item } of there) {
      // What stands on a worktop follows by itself.
      if (was.attachedTo?.kind === 'item') continue
      result.set(id, stand ? settled({ ...item, ...carry(stand, item) }, was, scene) : item)
    }
  }
  return result
}

type Stand = { from: Pose; to: Pose }

/** How the kitchen as a whole moves, or undefined when it stays. */
function standAfter(
  legs: Face[],
  pieces: Item[],
  now: Walls['now'],
  same: Walls['same'],
): Stand | undefined {
  const main = legs.find((leg) => now(leg, 0))
  if (!main) return undefined
  const ends = pieces.flatMap((piece) =>
    bodyOf(piece.position, piece.size, piece.rotationY).outline.map((point) =>
      dot(sub(point, main.origin), main.along),
    ),
  )
  const low = Math.min(...ends)
  const width = Math.max(...ends) - low
  const middle = low + width / 2
  const spot = now(main, middle)
  if (!spot) return undefined

  const other = legs.find((leg) => Math.abs(dot(leg.normal, main.normal)) < 0.5)
  const otherNow = other && now(other, 0)?.face
  if (other && otherNow) {
    if (same(main, spot.face) && same(other, otherNow)) return undefined
    const corner = cornerOf(main, other)
    const cornerNow = cornerOf(spot.face, otherNow)
    if (corner && cornerNow) {
      return { from: poseAt(corner, main), to: poseAt(cornerNow, spot.face) }
    }
  }
  if (same(main, spot.face)) return undefined
  const { run, offset } = spot.face
  const wanted = offset + spot.u
  // Out of the way of a wall at its end, as long as there is room.
  const distance = width <= run.end - run.start + TOUCH ? withinRun(run, wanted, width) : wanted
  const point = planOf(hangOnRun(run, distance, 0, 0).position)
  return { from: poseAt(onFace(main, middle), main), to: poseAt(point, spot.face) }
}

function carry({ from, to }: Stand, item: Item): Pose {
  const offset = toLocal(from, item.position)
  const now = standOn(to, { offset, rotation: turn(item.rotationY - from.rotationY) })
  // 180 and -180 are the same direction.
  return sameTurn(now.rotationY, item.rotationY) ? { ...now, rotationY: item.rotationY } : now
}

/** Upper cabinets stay below the ceiling, and know the wall they hang on. */
function settled(item: Item, was: Item, scene: Scene): Item {
  if (was.attachedTo?.kind !== 'wall') return item
  const { attachedTo: _, ...rest } = item
  const spot = behind(scene, item)
  if (!spot) return rest
  const { face, u } = spot
  const y = tidy(withinHeight(face.run.height, item.position.y, item.size.y))
  return {
    ...rest,
    position: { ...item.position, y },
    attachedTo: { kind: 'wall', wallId: face.wallId, side: face.side, at: { x: tidy(u), y } },
  }
}

/** Whether the kitchen that an item belongs to still suits the walls around it. */
export function kitchenFit(level: Level, defaults: Defaults, groupId: Id): KitchenFit {
  const pieces = (kitchens(level).get(groupId) ?? []).flatMap(([, item]) =>
    isKitchen(item) ? [item] : [],
  )
  if (!pieces.length) return 'fits'
  const scene = sceneOf(level, defaults)
  const spots = pieces.map((piece) => behind(scene, piece))
  // An island has no wall, and doesn't need one.
  if (spots.every((spot) => !spot)) return 'fits'
  for (const piece of pieces) {
    const body = bodyOf(piece.position, piece.size, piece.rotationY)
    if (scene.solids(body.bottom, body.top).some((solid) => colliding(body, solid))) return 'wall'
  }
  if (spots.some((spot) => !spot)) return 'gap'
  const covers = pieces.some(({ position, size }, i) => {
    const { face, u } = spots[i] as Spot
    const middle = face.offset + u
    return face.run.openings.some(
      ({ start, end, bottom, top }) =>
        Math.min(end, middle + size.x / 2) - Math.max(start, middle - size.x / 2) > TOUCH &&
        Math.min(top, position.y + size.y) - Math.max(bottom, position.y) > TOUCH,
    )
  })
  return covers ? 'opening' : 'fits'
}
