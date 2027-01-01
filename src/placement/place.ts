/** The rules for where an item goes when the user points somewhere. */

import { current } from 'immer'
import type { Attachment, Item, PlacementRequest, PlacementResult, Point, Vec3 } from '@/contracts'
import { carriersOf, hangOnRun, type Pose, pose, standOn, withinHeight, withinRun } from './attach'
import {
  clearancesOf,
  isCovering,
  type Other,
  othersOf,
  overlapsWith,
  roughGap,
  surfaceSpot,
} from './items'
import { type Face, type Scene, type Solid, sceneOf } from './scene'
import {
  add,
  axes,
  bodyOf,
  clamp,
  dot,
  extent,
  facing,
  footprint,
  moved,
  overlapping,
  planOf,
  type Stretch,
  sameHeights,
  sameTurn,
  settle,
  slide,
  sub,
  tidy,
  turn,
  wayOut,
} from './shapes'

/** All distances in millimetres. */
const RULES = {
  /** Gap between the back of a floor item and a wall at which it snaps. */
  wall: 200,
  /** Sliding along a wall, into a corner. */
  corner: 150,
  /** Against or in line with a neighbour, along a wall and in the open. */
  neighbour: 80,
  neighbourInTheOpen: 40,
  /** Neighbours further away than this are not lined up with. */
  neighbourhood: 600,
  /** Dragging a floor item this far through an outer wall still means "against that wall". */
  overshoot: 300,
  /** From a wall item or ceiling item to its wall or room. */
  reach: 500,
  /** Aside or up, to avoid an opening. */
  detour: 1500,
  /** A wall that the item already faces away from wins when two are about equally near. */
  loyalty: 50,
  /** Height of the middle of a picture, when the pointer says nothing about heights. */
  eyeLevel: 1500,
}

type Spot = Pose & { attachedTo?: Attachment; valid: boolean }

type Context = Omit<PlacementRequest, 'over'> & {
  over?: PlacementRequest['over']
  scene: Scene
  pointer: Point
  item?: Item
  others: Other[]
  covering: boolean
}

/** Tools pass drafts. Reading those is slow, and their walls look new every time. */
export const plain = <T>(value: T): T => {
  try {
    return current(value as object) as T
  } catch {
    return value
  }
}

export function place(request: PlacementRequest): PlacementResult {
  const level = plain(request.level)
  const defaults = plain(request.defaults)
  const { itemId, size, mount, over } = request
  const item = itemId === undefined ? undefined : level.items[itemId]
  const context: Context = {
    ...request,
    level,
    defaults,
    over: over?.kind === 'item' && over.id === itemId ? undefined : over,
    scene: sceneOf(level, defaults),
    pointer: planOf(request.point),
    item,
    others: othersOf(level, itemId),
    covering: mount === 'floor' && isCovering(item, size.y),
  }
  const spot = { floor, wall, ceiling, surface }[mount](context)
  const body = bodyOf(spot.position, size, spot.rotationY)
  const carriers = carriersOf(level.items, spot.attachedTo)
  const others = context.others.filter(({ id }) => !carriers.has(id))
  return {
    position: spot.position,
    rotationY: spot.rotationY,
    ...(spot.attachedTo && { attachedTo: spot.attachedTo }),
    valid: spot.valid,
    overlaps: context.covering ? [] : overlapsWith(body, others, carriers),
    clearances: clearancesOf(body, spot.rotationY, [...context.scene.barriers, ...others]),
  }
}

// --- walls near the pointer ---

type Near = { face: Face /** Along the wall. */; u: number /** In front of it. */; gap: number }

/**
 * Wall sides the pointer is in front of, or inside the nearest half of, nearest first. A pointer
 * inside an outer wall, or up to `overshoot` behind it, means the side with the room.
 */
function wallsNear(
  { scene, pointer, rotationY }: Context,
  overshoot: number,
  reach: number,
  loyalty = RULES.loyalty,
) {
  const found: (Near & { rank: number })[] = []
  for (const face of scene.faces) {
    const from = sub(pointer, face.origin)
    const u = dot(from, face.along)
    const gap = dot(from, face.normal) - face.half
    const beside = Math.max(0, face.start - u, u - face.end)
    const away = Math.hypot(gap, beside)
    if (beside > reach || gap > reach) continue
    const behind = scene.face(face.wallId, face.side === 'left' ? 'right' : 'left')
    const inner = face.roomId !== undefined && behind?.roomId === undefined
    const outer = face.roomId === undefined && behind?.roomId !== undefined
    if (outer && (overshoot > 0 || gap < -1)) continue
    if (gap < -face.half && !(inner && gap > -2 * face.half - overshoot)) continue
    const loyal = sameTurn(facing(face.normal), rotationY, 0.01)
    found.push({ face, u, gap, rank: away - (loyal ? loyalty : 0) })
  }
  return found.sort((a, b) => a.rank - b.rank)
}

/** Keeps the rotation exactly as it was when it is the right one already. */
const keepTurn = (wanted: number, rotationY: number) =>
  sameTurn(wanted, rotationY) ? rotationY : tidy(turn(wanted))

// --- floor ---

function floor(context: Context): Spot {
  const { scene, size, pointer, item, covering } = context
  const ceiling = scene.ceilingAt(pointer)
  const fitsBelowCeiling = ceiling === undefined || size.y <= ceiling + 0.5
  const solids = scene.solids(0, size.y).filter((solid) => !covering || solid.wall)
  const neighbours = covering
    ? []
    : context.others.filter(
        (other) => other.bottom < size.y && roughGap({ ...context.point }, size, other.item) < 1000,
      )
  if (!covering) {
    // Something that already stands outdoors, such as on a terrace, isn't pulled back in.
    const outdoors = item && scene.roomAt(planOf(item.position)) === undefined
    // The middle of a deep, narrow item in a corner is nearer to the wall beside it. Without the
    // extra loyalty it would turn round as soon as it is picked up again.
    const near = wallsNear(
      context,
      outdoors ? -1 : RULES.overshoot,
      size.z / 2 + RULES.wall,
      RULES.loyalty + Math.max(0, size.z - size.x) / 2,
    )
    for (const candidate of near) {
      const spot = againstWall(context, candidate, solids, neighbours)
      if (spot) return { ...spot, valid: fitsBelowCeiling }
    }
  }
  const spot = inTheOpen(context, solids, neighbours)
  return { ...spot, valid: spot.valid && fitsBelowCeiling }
}

function againstWall(
  { scene, size, pointer, rotationY }: Context,
  { face, u }: Near,
  solids: Solid[],
  neighbours: Other[],
): Pose | undefined {
  const rotation = keepTurn(facing(face.normal), rotationY)
  const at = add(add(face.origin, face.along, u), face.normal, face.half + size.z / 2)
  const outline = footprint(at, size, rotation)
  const stretches = solids.flatMap((solid) => slide(outline, solid.outline, face.along) ?? [])
  // At least a quarter of the item stays in front of the wall, so it never goes round its end.
  const along = face.offset + u
  const pastTheEnds = [
    { enter: Number.NEGATIVE_INFINITY, exit: face.run.start - size.x / 4 - along },
    { enter: face.run.end + size.x / 4 - along, exit: Number.POSITIVE_INFINITY },
  ]
  const by = settle(
    [...stretches, ...pastTheEnds],
    [
      ...ends(stretches, RULES.corner),
      ...lineUps(outline, face.along, rotation, neighbours, RULES.neighbour),
    ],
    size.x + size.z,
  )
  if (by === undefined || !isBacked(face, u + by, size)) return undefined
  const centre = add(at, face.along, by)
  const rooms = [scene.roomAt(pointer), scene.roomAt(centre)]
  // Reached through another wall.
  if (rooms[0] !== undefined && rooms[1] !== undefined && rooms[0] !== rooms[1]) return undefined
  return pose(centre, 0, rotation)
}

/** At least a quarter of the back must have a wall behind it, not a doorway or the wall's end. */
function isBacked(face: Face, u: number, size: Vec3): boolean {
  const [low, high] = [u + face.offset - size.x / 2, u + face.offset + size.x / 2]
  let backed = 0
  for (const { offset, solid, start, end } of face.run.faces) {
    for (const block of solid) {
      if (block.bottom > 1) continue
      const from = Math.max(low, offset + Math.max(block.start, start))
      const to = Math.min(high, offset + Math.min(block.end, end))
      backed += Math.max(0, to - from)
    }
  }
  return backed >= size.x / 4
}

const ends = (stretches: Stretch[], radius: number) =>
  stretches.flatMap(({ enter, exit }) => [enter, exit]).filter((by) => Math.abs(by) <= radius)

/** Distances at which an item touches a neighbour, or has an edge in line with one of its edges. */
function lineUps(
  outline: Point[],
  along: Point,
  rotation: number,
  neighbours: Other[],
  radius: number,
): number[] {
  const across = { x: -along.y, y: along.x }
  const [low, high] = extent(outline, along)
  const [near, far] = extent(outline, across)
  return neighbours.flatMap((other) => {
    const touch = slide(outline, other.outline, along)
    const found = touch ? [touch.enter, touch.exit] : []
    const [otherNear, otherFar] = extent(other.outline, across)
    const apart = Math.max(otherNear - far, near - otherFar)
    if (apart <= RULES.neighbourhood && sameTurn((rotation - other.item.rotationY) * 4, 0, 0.1)) {
      const [otherLow, otherHigh] = extent(other.outline, along)
      found.push(otherLow - low, otherHigh - high)
    }
    return found.filter((by) => Math.abs(by) <= radius)
  })
}

function inTheOpen(
  { size, pointer, rotationY }: Context,
  solids: Solid[],
  neighbours: Other[],
): Spot {
  const { right, front } = axes(rotationY)
  let centre = pointer
  let outline = footprint(centre, size, rotationY)
  for (const direction of [right, front]) {
    const walls = solids.flatMap((solid) => slide(outline, solid.outline, direction) ?? [])
    const tempting = [
      ...ends(walls, RULES.neighbour),
      ...lineUps(outline, direction, rotationY, neighbours, RULES.neighbourInTheOpen),
    ]
    const by = settle(walls, tempting, RULES.neighbour) ?? 0
    centre = add(centre, direction, by)
    outline = moved(outline, { x: direction.x * by, y: direction.y * by })
  }
  const out = pushOut(outline, solids, pointer)
  return { ...pose(out ? add(centre, out) : centre, 0, rotationY), valid: out !== undefined }
}

/** The move that frees an outline from walls and columns, towards the pointer's side of them. */
function pushOut(outline: Point[], solids: Solid[], pointer: Point): Point | undefined {
  const sorted = solids
    .map((solid) => {
      if (!solid.wall) return { solid, inFront: false, side: undefined }
      const from = sub(pointer, solid.wall.origin)
      const along = dot(from, solid.wall.along)
      const inFront = along >= solid.wall.start && along <= solid.wall.end
      const sign = dot(from, solid.wall.left) < 0 ? -1 : 1
      return {
        solid,
        inFront,
        side: { x: solid.wall.left.x * sign, y: solid.wall.left.y * sign },
      }
    })
    // Away from the wall in front first: that often solves the walls beside it too.
    .sort((a, b) => Number(b.inFront) - Number(a.inFront))
  let total: Point = { x: 0, y: 0 }
  let now = outline
  for (let round = 0; round < 6; round++) {
    let clear = true
    for (const { solid, inFront, side } of sorted) {
      const way = wayOut(
        now,
        solid.outline,
        (direction) => !side || dot(direction, side) > (inFront ? 0.1 : -0.1),
      )
      if (!way) continue
      clear = false
      total = add(total, way)
      now = moved(now, way)
    }
    if (clear) return total
  }
  return sorted.some(({ solid }) => overlapping(now, solid.outline)) ? undefined : total
}

// --- wall ---

function wall(context: Context): Spot {
  const { scene, size, point, over, item, rotationY, pointer } = context
  const knowsHeight = point.y > 0
  const hangs = item && (item.attachedTo?.kind === 'wall' || item.position.y > 0)
  const bottom = knowsHeight
    ? point.y - size.y / 2
    : hangs
      ? item.position.y
      : RULES.eyeLevel - size.y / 2
  const near = wallsNear(context, -1, RULES.reach).filter(
    ({ gap, face, u }) =>
      Math.hypot(gap, Math.max(0, face.start - u, u - face.end)) <= RULES.reach + 2 * face.half,
  )
  const pointed = over?.kind === 'wall' && near.find(({ face }) => face.wallId === over.id)
  const best = pointed || near[0]
  if (!best) return { ...pose(pointer, Math.max(0, bottom), rotationY), valid: false }

  const { face, u } = best
  const { run } = face
  const low = run.start + size.x / 2
  const high = run.end - size.x / 2
  const fits = low <= high + 0.5 && size.y <= run.height + 0.5
  const wanted = {
    along: withinRun(run, face.offset + u, size.x),
    bottom: withinHeight(run.height, bottom, size.y),
  }
  const hung = (along: number, height: number) => {
    const spot = hangOnRun(run, along, height, size.z)
    return { ...spot, rotationY: keepTurn(spot.rotationY, rotationY) }
  }
  if (!fits) return { ...hung(wanted.along, wanted.bottom), valid: false }

  // Each obstacle as the positions of the item, its middle and bottom, that would touch it.
  const openings = run.openings.map((opening) => ({
    enter: opening.start - size.x / 2,
    exit: opening.end + size.x / 2,
    bottom: opening.bottom - size.y,
    top: opening.top,
  }))
  const own = new Set(run.faces.map(({ wallId }) => wallId))
  const start = hung(wanted.along, wanted.bottom)
  const outline = footprint(planOf(start.position), size, start.rotationY)
  const solids = scene
    .solids(wanted.bottom, wanted.bottom + size.y)
    .filter((solid) => !solid.wall || !own.has(solid.wall.id))
    .flatMap((solid) => slide(outline, solid.outline, face.along) ?? [])
    .map(({ enter, exit }) => ({
      enter: wanted.along + enter,
      exit: wanted.along + exit,
      bottom: Number.NEGATIVE_INFINITY,
      top: Number.POSITIVE_INFINITY,
    }))
  const bounds = { low, high: Math.max(low, high), top: Math.max(0, run.height - size.y) }
  const weight = knowsHeight ? 1 : 2
  const clear = nearestHole(wanted, [...openings, ...solids], bounds, weight)
  if (clear) return { ...hung(clear.along, clear.bottom), valid: true }
  // No wall left beside the openings: in front of one, unless there is nothing behind it at all.
  const spot = nearestHole(wanted, solids, bounds, weight)
  if (!spot) return { ...start, valid: false }
  const floating = run.openings.some(
    (opening) =>
      opening.start <= spot.along - size.x / 2 &&
      opening.end >= spot.along + size.x / 2 &&
      opening.bottom <= spot.bottom &&
      opening.top >= spot.bottom + size.y,
  )
  return { ...hung(spot.along, spot.bottom), valid: !floating }
}

type OnWall = { along: number; bottom: number }

/** The nearest place on a wall outside all obstacles. It is always beside, above or below one. */
function nearestHole(
  wanted: OnWall,
  obstacles: (Stretch & { bottom: number; top: number })[],
  bounds: { low: number; high: number; top: number },
  heightWeight: number,
): OnWall | undefined {
  const blocking = obstacles.filter(({ enter, exit }) => exit > bounds.low && enter < bounds.high)
  const alongs = [wanted.along, ...blocking.flatMap(({ enter, exit }) => [enter, exit])]
  const bottoms = [wanted.bottom, ...blocking.flatMap(({ bottom, top }) => [bottom, top])]
  let best: (OnWall & { cost: number }) | undefined
  for (const along of alongs) {
    if (along < bounds.low - 0.01 || along > bounds.high + 0.01) continue
    for (const bottom of bottoms) {
      if (!(bottom >= -0.01 && bottom <= bounds.top + 0.01)) continue
      const cost = Math.abs(along - wanted.along) + heightWeight * Math.abs(bottom - wanted.bottom)
      if (cost > RULES.detour || (best && cost >= best.cost)) continue
      const blocked = blocking.some(
        (one) =>
          along > one.enter + 0.5 &&
          along < one.exit - 0.5 &&
          bottom > one.bottom + 0.5 &&
          bottom < one.top - 0.5,
      )
      if (!blocked) best = { along, bottom, cost }
    }
  }
  return best
}

// --- ceiling ---

function ceiling(context: Context): Spot {
  const { scene, size, defaults, over, rotationY } = context
  let { pointer } = context
  let roomId = scene.roomAt(pointer)
  if (roomId === undefined) {
    // In a wall, or just behind it: the room next to it.
    const near = wallsNear(context, RULES.overshoot, RULES.reach).find(
      ({ face, gap }) => face.roomId !== undefined && gap < 1,
    )
    if (near) {
      roomId = near.face.roomId
      const along = clamp(near.u, near.face.start, near.face.end)
      pointer = add(
        add(near.face.origin, near.face.along, along),
        near.face.normal,
        near.face.half + 1,
      )
    } else if (over?.kind === 'room' && scene.level.rooms[over.id]) roomId = over.id
  }
  const room = roomId === undefined ? undefined : scene.level.rooms[roomId]
  if (roomId === undefined || !room) {
    return {
      ...pose(pointer, Math.max(0, defaults.wallHeight - size.y), rotationY),
      valid: false,
    }
  }
  const height = Math.max(0, room.ceilingHeight - size.y)
  const outline = footprint(pointer, size, rotationY)
  const out = pushOut(outline, scene.solids(height, height + size.y), pointer)
  return {
    ...pose(out ? add(pointer, out) : pointer, height, rotationY),
    attachedTo: { kind: 'ceiling', roomId },
    valid: out !== undefined && size.y <= room.ceilingHeight + 0.5,
  }
}

// --- surface ---

function surface(context: Context): Spot {
  const { scene, size, point, over, rotationY, others, level, pointer } = context
  const pointedAt = over?.kind === 'item' ? level.items[over.id] : undefined
  // In 3D someone can point below a shelf. Then the shelf isn't meant, although it is above.
  const highest = pointedAt
    ? pointedAt.position.y + pointedAt.size.y + 1
    : over?.kind === 'room'
      ? 0
      : Number.POSITIVE_INFINITY
  const room = scene.ceilingAt(pointer) ?? Number.POSITIVE_INFINITY
  let best: { other: Other; spot: NonNullable<ReturnType<typeof surfaceSpot>> } | undefined
  for (const other of others) {
    if (other.top > highest || other.top + size.y > room + 0.5) continue
    if (best && other.top <= best.spot.top) continue
    const spot = surfaceSpot(other.item, point, size, rotationY)
    if (spot) best = { other, spot }
  }
  if (!best) return floor({ ...context, covering: false })
  const { item: base, id } = best.other
  const { at, half } = best.spot
  const limit = {
    x: Math.max(0, base.size.x / 2 - half.x),
    z: Math.max(0, base.size.z / 2 - half.y),
  }
  const attachedTo = {
    kind: 'item' as const,
    itemId: id,
    offset: {
      x: tidy(clamp(at.x, -limit.x, limit.x)),
      y: base.size.y,
      z: tidy(clamp(at.z, -limit.z, limit.z)),
    },
    rotation: tidy(turn(rotationY - base.rotationY)),
  }
  const { position } = standOn(base, attachedTo)
  const body = bodyOf(position, size, rotationY)
  const blocked = scene
    .solids(body.bottom, body.top)
    .some((solid) => sameHeights(body, solid) && overlapping(body.outline, solid.outline))
  return { position, rotationY, attachedTo, valid: !blocked }
}
