/** Finding a place to stand, and a good direction to look in. */
import { type CameraPose, type Id, type Level, type Point, toDegrees, toRadians } from '@/contracts'
import { registries, service } from '@/core'
import { add, contains, distance, edges, segmentDistance } from './plane'

export const BODY_RADIUS = 200
/** Distance to walls and furniture, best first. In a tight room a smaller one has to do. */
const CLEARANCES = [500, 350, BODY_RADIUS + 20]
const GRID = 24
const RAYS = 48
const VIEW_RAYS = 9
const FAR = 7000

type Segment = [Point, Point]
type Space = {
  outline: Point[]
  holes: Point[][]
  walls: Segment[]
  items: Point[][]
  /** What blocks the view: walls and tall furniture. */
  blockers: Segment[]
}

/** The corners of an item's footprint on the plan. */
export function footprint({ position, size, rotationY }: Level['items'][Id]): Point[] {
  const turn = toRadians(rotationY)
  return [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ].map(([sx = 0, sz = 0]) => {
    const [x, z] = [(sx * size.x) / 2, (sz * size.z) / 2]
    return {
      x: position.x + x * Math.cos(turn) + z * Math.sin(turn),
      y: position.z - x * Math.sin(turn) + z * Math.cos(turn),
    }
  })
}

function spaceOf(level: Level, roomId: Id, eyeHeight: number): Space | undefined {
  const room = service('geometry').roomShapes(level)[roomId]
  if (!room || room.outline.length < 3) return undefined
  const walls = [room.outline, ...room.holes].flatMap(edges)
  const { around, columns } = solids(level, eyeHeight)
  const tall = around.filter(({ position, size }) => position.y + size.y > eyeHeight - 200)
  return {
    outline: room.outline,
    holes: room.holes,
    walls,
    items: outlines([...around, ...columns]),
    blockers: [...walls, ...outlines([...tall, ...columns]).flatMap(edges)],
  }
}

function solids(level: Level, eyeHeight: number) {
  const around = Object.values(level.items).filter(({ source, position, size }) => {
    const solid = source.kind === 'model' || registries.itemTypes.get(source.typeId)?.solid
    return solid !== false && position.y < eyeHeight + 100 && position.y + size.y > 50
  })
  const columns = Object.values(level.columns).map(({ position, size, rotation }) => ({
    position: { x: position.x, y: 0, z: position.y },
    size,
    rotationY: rotation,
  }))
  return { around, columns }
}
const outlines = (list: Pick<Level['items'][Id], 'position' | 'size' | 'rotationY'>[]) =>
  list.map((entry) => footprint(entry as Level['items'][Id]))
let cached: { level: Level; height: number; paths: Point[][] } | undefined
export function obstacles(level: Level, height: number) {
  if (cached?.level === level && cached.height === height) return cached.paths
  const { around, columns } = solids(level, height)
  const paths = outlines([...around, ...columns])
  cached = { level, height, paths }
  return paths
}

/** Free distance around a point; negative when it is outside the room or inside furniture. */
function clearance({ outline, holes, walls, items }: Space, point: Point, ignoreItems = false) {
  if (!contains(outline, point) || holes.some((hole) => contains(hole, point))) return -1
  let free = Math.min(...walls.map((wall) => segmentDistance(point, wall)))
  if (ignoreItems) return free
  for (const item of items) {
    if (contains(item, point)) return -1
    for (const edge of edges(item)) free = Math.min(free, segmentDistance(point, edge))
  }
  return free
}

/** How far one can see from a point in a direction. */
function sight(point: Point, direction: Point, blockers: Segment[]) {
  let far = FAR
  for (const [a, b] of blockers) {
    const edge = add(b, a, -1)
    const to = add(a, point, -1)
    const cross = direction.x * edge.y - direction.y * edge.x
    if (Math.abs(cross) < 1e-9) continue
    const t = (to.x * edge.y - to.y * edge.x) / cross
    const s = (to.x * direction.y - to.y * direction.x) / cross
    if (t > 0 && t < far && s >= 0 && s <= 1) far = t
  }
  return far
}

/** A direction as `yaw`: a camera looks along -z, up on the plan, at yaw 0. */
const yawOf = (direction: Point) => toDegrees(Math.atan2(-direction.x, -direction.y))

/** The direction with the widest open view. */
function bestView(point: Point, blockers: Segment[]) {
  const directions = Array.from({ length: RAYS }, (_, i) => {
    const angle = (i / RAYS) * 2 * Math.PI
    return { x: Math.cos(angle), y: Math.sin(angle) }
  })
  const distances = directions.map((direction) => sight(point, direction, blockers))
  let best = { yaw: 0, score: -1 }
  directions.forEach((direction, i) => {
    let score = 0
    for (let j = 0; j < VIEW_RAYS; j++) {
      score += distances[(i + j - (VIEW_RAYS >> 1) + RAYS) % RAYS] ?? 0
    }
    if (score > best.score) best = { yaw: yawOf(direction), score }
  })
  return best
}

function candidates(space: Space, centre: Point, ignoreItems = false) {
  const xs = space.outline.map((p) => p.x)
  const ys = space.outline.map((p) => p.y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const points = [centre]
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      points.push({ x: left + ((i + 0.5) / GRID) * width, y: top + ((j + 0.5) / GRID) * height })
    }
  }
  return points.map((point) => ({ point, free: clearance(space, point, ignoreItems) }))
}

/** Places in a room where a person fits, or as good as it gets in a full or tiny one. */
function freePlaces(space: Space, centre: Point): Point[] {
  const all = candidates(space, centre)
  for (const wanted of CLEARANCES) {
    const good = all.filter(({ free }) => free >= wanted)
    if (good.length) return good.map(({ point }) => point)
  }
  // Nobody fits beside the furniture: stand as far from the walls as possible.
  const loose = candidates(space, centre, true)
  const most = loose.reduce((a, b) => (b.free > a.free ? b : a))
  return [most.point]
}

/** A free place in a room with a wide view across it. */
export function viewOfRoom(level: Level, roomId: Id, eyeHeight: number): CameraPose | undefined {
  const space = spaceOf(level, roomId, eyeHeight)
  const centre = service('geometry').roomShapes(level)[roomId]?.centre
  if (!space || !centre) return undefined
  const views = freePlaces(space, centre).map((point) => ({
    point,
    ...bestView(point, space.blockers),
  }))
  const { point, yaw } = views.reduce((a, b) => (b.score > a.score ? b : a))
  return { position: { x: point.x, y: eyeHeight, z: point.y }, yaw, pitch: -12 }
}

/** The place itself if a person can stand there, otherwise the nearest one in the same room. */
export function standingPlace(level: Level, roomId: Id, near: Point, eyeHeight: number): Point {
  const space = spaceOf(level, roomId, eyeHeight)
  const centre = service('geometry').roomShapes(level)[roomId]?.centre
  if (!space || !centre || clearance(space, near) >= BODY_RADIUS) return near
  return freePlaces(space, centre).reduce((a, b) => (distance(b, near) < distance(a, near) ? b : a))
}
