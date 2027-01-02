/** Finds a free place for a new item, in the room the user is looking at. */
import {
  type Defaults,
  type Id,
  type Item,
  type Level,
  leftNormal,
  type Mount,
  type PlacementRequest,
  type PlacementResult,
  type Point,
  type RoomShape,
  toDegrees,
  toRadians,
} from '@/contracts'
import { editorStore, registries, service } from '@/core'

export type Scope = { level: Level; defaults: Defaults }
export type Try = Pick<PlacementRequest, 'point' | 'over'> & {
  rotationY?: number
  rank?: number
  cost?: number
}

/** All distances in millimetres, angles in degrees. */
const STEP = 300
const WALL_STEP = 250
const MAX_TRIES = 200
/** Small things are put on top of furniture between these heights. */
const TABLE_HEIGHT = { from: 300, to: 1200 }
/** Kept free on both sides of a doorway. Behind a door also the width of its leaf. */
const DOORWAY = 800
/** Openings that start higher than this are windows, whatever they are called. */
const STEP_OVER = 50
/** What is seen well in 3D is at most this far from the middle of the picture. */
const HALF_VIEW = 35
const TOO_NEAR = 700
const GOOD_DISTANCE = 2500
/** Free space that makes a place comfortable: in front of a wardrobe, and around a table. */
const IN_FRONT = 600
const AROUND = 400
/** Between two pictures on a wall. */
const BESIDE = 100

/** How bad it is when a place isn't perfect. The place with the lowest sum is taken. */
const PROBLEM = {
  overlap: 1000,
  otherRoom: 500,
  doorway: 300,
  coversWindow: 40,
  onViewer: 100,
  notAtWall: 60,
  notAtWindow: 80,
  outOfView: 30,
  oddHeight: 25,
  crowded: 5,
}

const planOf = ({ position }: Pick<Item, 'position'>): Point => ({ x: position.x, y: position.z })
const add = (a: Point, b: Point, scale = 1) => ({ x: a.x + b.x * scale, y: a.y + b.y * scale })
const sub = (a: Point, b: Point) => add(a, b, -1)
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
const length = (a: Point) => Math.hypot(a.x, a.y)
const typeOf = ({ source }: Item) =>
  source.kind === 'catalogue' ? registries.itemTypes.get(source.typeId) : undefined

/** What the item is attached to counts more than its type: a box can hang on a wall. */
export function mountOf(item: Item): Mount {
  const attached = item.attachedTo?.kind
  const own = item.source.kind === 'model' ? item.source.mount : typeOf(item)?.mount
  return attached === 'item' ? 'surface' : (attached ?? own ?? 'floor')
}

/** Furniture that people put with its back against a wall. */
const AGAINST_WALL = ['wardrobe', 'chest', 'shelf', 'bed', 'sofa', 'desk', 'curtains'].map(
  (id) => `catalogue.${id}`,
)
function belongsAtWall(item: Item) {
  const type = typeOf(item)
  const { x, y, z } = item.size
  // Nobody says what an imported model is. Its size tells: tall, or long and either deep but
  // higher than a table, such as a sofa, or shallow, such as a low board for a television.
  if (item.source.kind === 'model')
    return !isRug(item) && (y >= 1200 || (x >= 1200 && (y >= 800 || z <= 500)))
  return (
    !!type &&
    (AGAINST_WALL.includes(type.id) || ['kitchen', 'plants', 'bathroom'].includes(type.category))
  )
}

const isCurtain = (item: Item) => typeOf(item)?.id === 'catalogue.curtains'
/** Imported models as in the placement rules: whatever is that flat on the floor. */
const isRug = (item: Item) =>
  item.source.kind === 'model'
    ? item.size.y <= 30 && mountOf(item) === 'floor'
    : typeOf(item)?.solid === false

const FLAT_TOPS = ['table', 'desk', 'chest', 'placeholder'].map((id) => `catalogue.${id}`)
/** Imported chairs and sofas have backs, so what is lower is most likely a table. */
const hasFlatTop = (item: Item) =>
  item.source.kind === 'model' ? item.size.y < 800 : FLAT_TOPS.includes(typeOf(item)?.id ?? '')

// --- where the user is looking ---

type Eye = { at: Point; ahead: Point }
type Target = { room?: RoomShape; eye?: Eye; middle?: Point }

const largest = (rooms: RoomShape[]) => [...rooms].sort((a, b) => b.area - a.area)[0]

function roomInView(level: Level): Target {
  const geometry = service('geometry')
  const shapes = geometry.roomShapes(level)
  const at = (point: Point) => shapes[geometry.roomAt(level, point) ?? '']
  const { mode, selection, planArea } = editorStore.getState()
  const pose = mode === 'plan' ? undefined : service('viewer').cameraPose()
  if (pose) {
    const yaw = toRadians(pose.yaw)
    const eye = {
      at: { x: pose.position.x, y: pose.position.z },
      ahead: { x: -Math.sin(yaw), y: -Math.cos(yaw) },
    }
    const inside = at(eye.at)
    const ceiling = level.rooms[inside?.roomId ?? '']?.ceilingHeight ?? 0
    if (inside && pose.position.y < ceiling) return { room: inside, eye }
    // From above or from outside: what the middle of the picture shows.
    const down = -Math.tan(toRadians(pose.pitch))
    const floor = down > 0 ? pose.position.y / down : Number.POSITIVE_INFINITY
    const middle = add(eye.at, eye.ahead, Math.min(floor, GOOD_DISTANCE))
    const seen = Number.isFinite(floor) ? at(add(eye.at, eye.ahead, floor)) : undefined
    if (seen) return { room: seen, middle }
    for (let far = 0; far <= 20_000; far += WALL_STEP) {
      const room = at(add(eye.at, eye.ahead, far))
      if (room) return { room, middle }
    }
    return { room: largest(Object.values(shapes)), middle }
  }

  const visible = ({ x, y }: Point) =>
    !planArea ||
    (x >= planArea.from.x && x <= planArea.to.x && y >= planArea.from.y && y <= planArea.to.y)
  const middle = planArea && {
    x: (planArea.from.x + planArea.to.x) / 2,
    y: (planArea.from.y + planArea.to.y) / 2,
  }
  const [selected] = selection
  const item = selected?.kind === 'item' ? level.items[selected.id] : undefined
  const chosen =
    selected?.kind === 'room'
      ? shapes[selected.id]
      : item && visible(planOf(item))
        ? at(planOf(item))
        : undefined
  if (chosen) return { room: chosen, middle }
  const all = Object.values(shapes)
  // Zoomed in on a part of the flat: the room in the middle, or the largest one that shows.
  const zoomed = all.some(({ outline }) => !outline.every(visible))
  const near = zoomed && middle && at(middle)
  const shown = all.filter(({ centre, outline }) => [centre, ...outline].some(visible))
  return { room: near || largest(shown) || largest(all), middle }
}

// --- places to try ---

/** Points from the middle outwards, in the room if there is one. */
function pointsIn(level: Level, { room, middle }: Target): Point[] {
  const centre = room?.centre ?? middle ?? { x: 0, y: 0 }
  const outline = room?.outline ?? [
    add(centre, { x: -3000, y: -3000 }),
    add(centre, { x: 3000, y: 3000 }),
  ]
  const steps = (values: number[], from: number) => {
    const first = Math.ceil((Math.min(...values) - from) / STEP)
    const last = Math.floor((Math.max(...values) - from) / STEP)
    return Array.from(
      { length: Math.max(0, last - first + 1) },
      (_, i) => from + (first + i) * STEP,
    )
  }
  const ys = steps(
    outline.map((p) => p.y),
    centre.y,
  )
  return steps(
    outline.map((p) => p.x),
    centre.x,
  )
    .flatMap((x) => ys.map((y) => ({ x, y })))
    .filter((point) => !room || service('geometry').roomAt(level, point) === room.roomId)
    .sort((a, b) => length(sub(a, centre)) - length(sub(b, centre)))
}

const angleOff = ({ at, ahead }: Eye, point: Point) => {
  const to = sub(point, at)
  return toDegrees(Math.acos(Math.min(1, Math.max(-1, dot(to, ahead) / (length(to) || 1)))))
}

function openTries(level: Level, target: Target, height: number): Try[] {
  const { room, eye } = target
  return pointsIn(level, target).map((point, i) => ({
    point: { x: point.x, y: height, z: point.y },
    ...(room && { over: { kind: 'room' as const, id: room.roomId } }),
    rank: eye
      ? angleOff(eye, point) / 30 +
        Math.abs(length(sub(point, eye.at)) - GOOD_DISTANCE) / GOOD_DISTANCE
      : i,
  }))
}

/** Along the walls of the room: the ones in view first, otherwise from the middle of the longest. */
function wallTries(
  { level, defaults }: Scope,
  { room, eye }: Target,
  size: Item['size'],
  hangs: boolean,
) {
  const shapes = service('geometry').wallShapes(level, defaults)
  const sides = room
    ? (level.rooms[room.roomId]?.wallSides ?? [])
    : Object.keys(level.walls).flatMap((wallId) =>
        (['left', 'right'] as const).map((side) => ({ wallId, side })),
      )
  const faces = sides.flatMap(({ wallId, side }) => {
    const shape = shapes[wallId]
    if (!shape) return []
    const [a, b] = shape[side]
    const left = leftNormal(...shape.ends)
    const normal = side === 'left' ? left : { x: -left.x, y: -left.y }
    return { wallId, a, normal, along: sub(b, a), long: length(sub(b, a)), height: shape.height }
  })
  const longest = Math.max(0, ...faces.map(({ long }) => long))
  return faces.flatMap(({ wallId, a, normal, along, long, height }): Try[] => {
    // From the middle to both ends, and right into the corners.
    const reach = Math.max(0, (long - size.x) / 2)
    const offs = [reach, -reach]
    for (let off = 0; off < reach; off += WALL_STEP) offs.push(off, -off)
    return [...new Set(offs)].map((off) => {
      const at = add(a, along, (long / 2 + off) / (long || 1))
      const centre = add(at, normal, hangs ? 0 : size.z / 2)
      const from = eye && sub(at, eye.at)
      const rank = from
        ? angleOff(eye, at) / 30 +
          length(from) / 8000 +
          (1 + dot(normal, from) / (length(from) || 1)) / 2
        : (longest - long) / 1000 + Math.abs(off) / 2000
      return {
        // Height 0 leaves the height to the placement rules.
        point: { x: centre.x, y: 0, z: centre.y },
        over: { kind: 'wall' as const, id: wallId },
        rotationY: toDegrees(Math.atan2(normal.x, normal.y)),
        rank: rank + (height < size.y ? 3 : 0),
      }
    })
  })
}

/** In front of the middle of every window of the room. */
function windowTries({ level, defaults }: Scope, { room, eye }: Target, size: Item['size']) {
  const shapes = service('geometry').wallShapes(level, defaults)
  return Object.values(level.openings).flatMap((opening): Try[] => {
    const shape = shapes[opening.wallId]
    if (opening.kind !== 'window' || !shape) return []
    const inside = level.rooms[room?.roomId ?? '']?.wallSides ?? []
    return inside
      .filter(({ wallId }) => wallId === opening.wallId)
      .map(({ side }) => {
        const [from, to] = shape.ends
        const along = sub(to, from)
        const middle = (opening.offset + opening.width / 2) / (length(along) || 1)
        const left = leftNormal(from, to)
        const normal = side === 'left' ? left : { x: -left.x, y: -left.y }
        const thickness = level.walls[opening.wallId]?.thickness ?? 0
        const at = add(add(from, along, middle), normal, (thickness + size.z) / 2)
        return {
          point: { x: at.x, y: 0, z: at.y },
          over: { kind: 'wall', id: opening.wallId },
          rotationY: toDegrees(Math.atan2(normal.x, normal.y)),
          rank: eye ? angleOff(eye, at) : -opening.width,
        }
      })
  })
}

/** On the selected piece of furniture, or what the selected thing stands on, or any table. */
function tableTries(level: Level, { room, eye }: Target, size: Item['size']): Try[] {
  const [selected] = editorStore.getState().selection
  const chosen = selected?.kind === 'item' ? level.items[selected.id] : undefined
  const carrier = chosen?.attachedTo?.kind === 'item' ? chosen.attachedTo.itemId : selected?.id
  const first = (id: Id, item: Item) =>
    id === carrier ? -1 : eye ? angleOff(eye, planOf(item)) : 0
  return Object.entries(level.items)
    .filter(([id, item]) => {
      const top = item.position.y + item.size.y
      const fits = item.size.x >= size.x && item.size.z >= size.z
      return (
        fits &&
        mountOf(item) === 'floor' &&
        hasFlatTop(item) &&
        top >= TABLE_HEIGHT.from &&
        top <= TABLE_HEIGHT.to &&
        ((id === carrier && !eye) ||
          service('geometry').roomAt(level, planOf(item)) === room?.roomId)
      )
    })
    .sort(([a, one], [b, other]) => first(a, one) - first(b, other))
    .flatMap(([id, item]) => {
      const angle = toRadians(item.rotationY)
      const spots = [0, -1, 1, -2, 2].flatMap((column) =>
        [0, -1, 1].map((row) => [column * (size.x + 20), row * (size.z + 20)] as const),
      )
      return spots
        .filter(
          ([x, z]) =>
            Math.abs(x) + size.x / 2 <= item.size.x / 2 &&
            Math.abs(z) + size.z / 2 <= item.size.z / 2,
        )
        .map(([x, z]) => ({
          point: {
            x: item.position.x + x * Math.cos(angle) + z * Math.sin(angle),
            y: item.position.y + item.size.y,
            z: item.position.z - x * Math.sin(angle) + z * Math.cos(angle),
          },
          over: { kind: 'item' as const, id },
          rotationY: item.rotationY,
        }))
    })
}

const inOrder = (tries: Try[]) =>
  tries.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).slice(0, MAX_TRIES)

function triesFor(scope: Scope, target: Target, item: Item, mount: Mount): Try[] {
  const { level } = scope
  const { size } = item
  if (mount === 'wall') return inOrder(wallTries(scope, target, size, true))
  const ceiling = level.rooms[target.room?.roomId ?? '']?.ceilingHeight ?? 0
  // A lamp belongs in the middle of the room, wherever one looks.
  if (mount === 'ceiling') return inOrder(openTries(level, { room: target.room }, ceiling))
  const open = inOrder(openTries(level, target, 0))
  if (mount === 'surface') return [...tableTries(level, target, size), ...open]
  const turned =
    size.x === size.z ? [] : open.map((one) => ({ ...one, rotationY: item.rotationY + 90 }))
  if (!belongsAtWall(item)) return [...open, ...turned]
  const atWall = inOrder(wallTries(scope, target, size, false))
  if (isCurtain(item)) {
    const elsewhere = atWall.map((one) => ({ ...one, cost: PROBLEM.notAtWindow }))
    return [...inOrder(windowTries(scope, target, size)), ...elsewhere]
  }
  return [...atWall, ...open, ...turned]
}

// --- judging a place ---

type Zone = { outline: Point[]; bottom: number; top: number; cost: number }

export function outlineOf(
  { position, rotationY }: Pick<Item, 'position' | 'rotationY'>,
  size: Item['size'],
) {
  const angle = toRadians(rotationY)
  const right = { x: Math.cos(angle), y: -Math.sin(angle) }
  const front = { x: Math.sin(angle), y: Math.cos(angle) }
  const corner = (x: number, z: number) =>
    add(add(planOf({ position }), right, (x * size.x) / 2), front, (z * size.z) / 2)
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
}

/** Whether two convex outlines overlap by more than a millimetre. */
export function overlapping(a: Point[], b: Point[]) {
  return [a, b].every((shape) =>
    shape.every((p, i) => {
      const edge = sub(shape[(i + 1) % shape.length] as Point, p)
      const normal = { x: edge.y / (length(edge) || 1), y: -edge.x / (length(edge) || 1) }
      const [one, other] = [a, b].map((points) => points.map((point) => dot(point, normal)))
      if (!one || !other) return false
      return Math.min(...one) < Math.max(...other) - 1 && Math.min(...other) < Math.max(...one) - 1
    }),
  )
}

/** Places that should stay free: doorways with their swing, windows, other rugs, the viewer. */
function zonesFor({ level, defaults }: Scope, item: Item, mount: Mount, eye?: Eye): Zone[] {
  if (mount === 'floor' && isRug(item)) {
    return Object.values(level.items)
      .filter(isRug)
      .map((rug) => ({
        outline: outlineOf(rug, rug.size),
        bottom: 0,
        top: 100,
        cost: PROBLEM.overlap,
      }))
  }
  const shapes = service('geometry').wallShapes(level, defaults)
  const zones = Object.values(level.openings).flatMap((opening): Zone[] => {
    const shape = shapes[opening.wallId]
    if (!shape) return []
    const [from, to] = shape.ends
    const along = sub(to, from)
    const middle = add(from, along, (opening.offset + opening.width / 2) / (length(along) || 1))
    if (opening.kind === 'window' && isCurtain(item)) return []
    const isDoorway = opening.kind !== 'window' && opening.sill <= STEP_OVER
    const depth = !isDoorway ? 100 : Math.max(DOORWAY, opening.kind === 'door' ? opening.width : 0)
    const half = (level.walls[opening.wallId]?.thickness ?? 0) / 2
    return [
      {
        outline: outlineOf(
          {
            position: { x: middle.x, y: 0, z: middle.y },
            rotationY: toDegrees(Math.atan2(-along.y, along.x)),
          },
          { x: opening.width, y: 0, z: 2 * (half + depth) },
        ),
        bottom: opening.sill,
        top: opening.sill + opening.height,
        cost: isDoorway || mount === 'wall' ? PROBLEM.doorway : PROBLEM.coversWindow,
      },
    ]
  })
  if (eye && mount === 'floor') {
    const position = { x: eye.at.x, y: 0, z: eye.at.y }
    zones.push({
      outline: outlineOf({ position, rotationY: 0 }, { x: 900, y: 0, z: 900 }),
      bottom: 0,
      top: 2000,
      cost: PROBLEM.onViewer,
    })
  }
  return zones
}

function isInView(level: Level, { at, ahead }: Eye, point: Point, roomId?: Id) {
  const to = sub(point, at)
  const far = length(to)
  if (far < TOO_NEAR || angleOff({ at, ahead }, point) > HALF_VIEW) return false
  // Round a corner of the room isn't in view either.
  for (let gone = WALL_STEP; gone < far; gone += WALL_STEP) {
    if (service('geometry').roomAt(level, add(at, to, gone / far)) !== roomId) return false
  }
  return true
}

/** 0 for a perfect place. */
function judge(
  { level }: Scope,
  { room, eye }: Target,
  item: Item,
  mount: Mount,
  zones: Zone[],
  result: PlacementResult,
): number {
  const { size } = item
  const { position, rotationY, attachedTo, overlaps, clearances } = result
  let cost = overlaps.length * PROBLEM.overlap
  // What stands on a table is as good as the table.
  if (attachedTo?.kind === 'item') return cost
  const centre = planOf(result)
  if (room && service('geometry').roomAt(level, centre) !== room.roomId) cost += PROBLEM.otherRoom
  const outline = outlineOf(result, size)
  for (const zone of zones) {
    if (position.y >= zone.top - 1 || position.y + size.y <= zone.bottom + 1) continue
    if (overlapping(outline, zone.outline)) cost += zone.cost
  }
  if (mount === 'ceiling' || (mount === 'floor' && isRug(item))) return cost
  if (eye && !isInView(level, eye, centre, room?.roomId)) cost += PROBLEM.outOfView

  const angle = toRadians(rotationY)
  const front = { x: Math.sin(angle), y: Math.cos(angle) }
  const free = { front: Infinity, back: Infinity, beside: Infinity }
  for (const { from, distance } of clearances) {
    const ahead = dot(sub(from, centre), front)
    const side = Math.abs(ahead) < size.z / 2 - 0.5 ? 'beside' : ahead > 0 ? 'front' : 'back'
    free[side] = Math.min(free[side], distance)
  }
  if (mount === 'wall') {
    if (Math.abs(position.y + size.y / 2 - 1500) > 150) cost += PROBLEM.oddHeight
    if (free.beside < BESIDE) cost += PROBLEM.crowded
  } else if (belongsAtWall(item)) {
    if (free.back > 5) cost += PROBLEM.notAtWall
    if (free.front < IN_FRONT) cost += PROBLEM.crowded
  } else if (mount === 'floor' && Math.min(free.front, free.back, free.beside) < AROUND) {
    cost += PROBLEM.crowded
  }
  return cost
}

/** The best of these places, and how good it is. Stops at the first perfect one. */
export function bestOf(scope: Scope, target: Target, item: Item, mount: Mount, tries: Try[]) {
  const zones = zonesFor(scope, item, mount, target.eye)
  let best: { spot: PlacementResult; cost: number } | undefined
  for (const { point, over, rotationY = item.rotationY, cost: extra = 0 } of tries) {
    const spot = service('placement').place({
      ...scope,
      size: item.size,
      mount,
      rotationY,
      point,
      ...(over && { over }),
    })
    if (!spot.valid) continue
    const cost = extra + judge(scope, target, item, mount, zones, spot)
    if (!best || cost < best.cost) best = { spot, cost }
    if (cost === 0) break
  }
  return best
}

/** Nothing stands in anything else, and no doorway is blocked. */
export const isFree = (cost: number) => cost < PROBLEM.doorway

/**
 * A place for a new item. When the room is full it is the one that disturbs least, so the result
 * can overlap things. Without `room` it goes where the user is looking. Undefined when there is no wall or ceiling to attach it to.
 */
export function findSpot(
  scope: Scope,
  item: Item,
  mount: Mount,
  room?: RoomShape,
): PlacementResult | undefined {
  const { level } = scope
  const target = room ? { room } : roomInView(level)
  const others = Object.values(service('geometry').roomShapes(level))
    .filter(({ roomId }) => roomId !== target.room?.roomId)
    .sort((a, b) => b.area - a.area)
  // Another room only when it doesn't fit into this one at all.
  for (const here of [target, ...others.map((other) => ({ room: other }))]) {
    const best = bestOf(scope, here, item, mount, triesFor(scope, here, item, mount))
    if (best) return best.spot
  }
  if (mount === 'wall' || (mount === 'ceiling' && !target.room)) return undefined
  // Larger than every room. It can be made smaller once it is there.
  const { x, y } = target.room?.centre ?? target.middle ?? { x: 0, y: 0 }
  return service('placement').place({
    ...scope,
    size: item.size,
    mount,
    rotationY: item.rotationY,
    point: { x, y: 0, z: y },
  })
}
