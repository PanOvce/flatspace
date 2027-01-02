/** Draws a ready-made flat by the names of its corners. Lengths are in millimetres, as on the plan. */
import {
  type Id,
  type Item,
  type KitchenRequest,
  type Level,
  leftNormal,
  type MaterialUse,
  type Opening,
  type PartFinish,
  type Point,
  type Project,
  type Side,
  toDegrees,
  toRadians,
  type Vec3,
} from '@/contracts'
import {
  defaultCeilingFinish,
  defaultFloorFinish,
  defaultWallFinish,
  newId,
  paint,
  service,
  surface,
} from '@/core'

/** Colours or materials of parts that differ from a new item. */
type Looks = Record<string, string | MaterialUse>
type More = {
  size?: [x: number, y: number, z: number]
  looks?: Looks
  options?: Record<string, number | boolean>
}

const lookOf = (look: string | MaterialUse, old: PartFinish | undefined): PartFinish => {
  if (typeof look !== 'string') return { kind: 'replace', use: look }
  // Only another colour: cloth stays cloth, and wood stays wood.
  return { kind: 'replace', use: { ...(old?.kind === 'replace' ? old.use : {}), ...paint(look) } }
}

export function kit(
  level: Level,
  { defaults }: Pick<Project, 'defaults'>,
  corners: Record<string, [x: number, y: number]>,
) {
  const nodes: Record<string, Id> = {}
  for (const [name, [x, y]] of Object.entries(corners)) {
    const id = newId()
    nodes[name] = id
    level.nodes[id] = { x, y }
  }
  const walls: Record<string, Id> = {}
  const at = (name: string): Point => {
    const [x, y] = corners[name] ?? [0, 0]
    return { x, y }
  }

  function wall(name: string) {
    const id = walls[name]
    const found = id && level.walls[id]
    if (!found) throw new Error(`No wall "${name}"`)
    const [a = '', b = ''] = name.split('-')
    const [from, to] = [at(a), at(b)]
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    return { id, wall: found, from, to, length }
  }

  /** Where the wall is, seen from the side: `u` from its left end. */
  function onWall(name: string, side: Side, point: Point, depth: number) {
    const { id, wall: found, from, to, length } = wall(name)
    const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    const t = (point.x - from.x) * along.x + (point.y - from.y) * along.y
    const left = leftNormal(from, to)
    const sign = side === 'left' ? 1 : -1
    const normal = { x: left.x * sign, y: left.y * sign }
    const out = found.thickness / 2 + depth / 2
    return {
      wallId: id,
      u: side === 'right' ? t : length - t,
      x: from.x + along.x * t + normal.x * out,
      z: from.y + along.y * t + normal.y * out,
      rotationY: toDegrees(Math.atan2(normal.x, normal.y)),
    }
  }

  function make(typeId: string, { size, looks = {}, options }: More = {}): Item {
    const id = typeId.includes('.') ? typeId : `catalogue.${typeId}`
    const item = service('catalogue').createItem(id)
    if (size) item.size = { x: size[0], y: size[1], z: size[2] }
    if (options) item.source = { kind: 'catalogue', typeId: id, params: options }
    for (const [part, look] of Object.entries(looks)) {
      item.parts[part] = lookOf(look, item.parts[part])
    }
    return item
  }
  const add = (item: Item): Id => {
    const id = newId()
    level.items[id] = item
    return id
  }

  return {
    /** `from-to`, by the names of the corners. */
    walls(...names: string[]) {
      for (const name of names) {
        const id = newId()
        const [from = '', to = ''] = name.split('-').map((corner) => nodes[corner])
        walls[name] = id
        level.walls[id] = {
          from,
          to,
          thickness: defaults.wallThickness,
          left: defaultWallFinish(),
          right: defaultWallFinish(),
        }
      }
    },
    /** `around` are the corners, counter-clockwise on the plan. Returns the room's id. */
    room(around: string[], look: { walls?: MaterialUse; floor?: MaterialUse } = {}): Id {
      const id = newId()
      const wallSides = around.map((from, i) => {
        const to = around[(i + 1) % around.length]
        const forwards = walls[`${from}-${to}`]
        const wallId = forwards ?? walls[`${to}-${from}`]
        if (!wallId) throw new Error(`No wall between "${from}" and "${to}"`)
        return { wallId, side: (forwards ? 'left' : 'right') as Side }
      })
      for (const { wallId, side } of wallSides) {
        const found = level.walls[wallId]
        if (found && look.walls) found[side] = surface({ ...look.walls })
      }
      level.rooms[id] = {
        wallSides,
        name: '',
        ceilingHeight: defaults.wallHeight,
        floor: look.floor ? surface(look.floor) : defaultFloorFinish(),
        ceiling: defaultCeilingFinish(),
      }
      return id
    },
    paintWall(name: string, side: Side, color: string) {
      wall(name).wall[side] = surface(paint(color))
    },
    window(name: string, offset: number, width = 1500, height = 1300, sill = 900) {
      const { id: wallId } = wall(name)
      level.openings[newId()] = { wallId, kind: 'window', offset, width, height, sill, parts: {} }
    },
    door(name: string, offset: number, swing: Opening['swing'], width = 900) {
      const { id: wallId } = wall(name)
      const size = { width, height: 2100, sill: 0 }
      level.openings[newId()] = { wallId, kind: 'door', offset, swing, ...size, parts: {} }
    },
    /** Stands on the floor, with its middle at `x`, `y`. 0 faces down on the plan, 90 right. */
    put(typeId: string, x: number, y: number, rotationY = 0, more?: More) {
      return add({ ...make(typeId, more), position: { x, y: 0, z: y }, rotationY })
    },
    /** With its back to this wall, as near as possible to a point. */
    against(typeId: string, name: string, side: Side, [x, y]: [number, number], more?: More) {
      const item = make(typeId, more)
      const spot = onWall(name, side, { x, y }, item.size.z)
      const position = { x: spot.x, y: 0, z: spot.z }
      return add({ ...item, position, rotationY: spot.rotationY })
    },
    hang(
      typeId: string,
      name: string,
      side: Side,
      [x, y]: [number, number],
      bottom: number,
      more?: More,
    ) {
      const item = make(typeId, more)
      const { wallId, u, rotationY, ...spot } = onWall(name, side, { x, y }, item.size.z)
      return add({
        ...item,
        position: { x: spot.x, y: bottom, z: spot.z },
        rotationY,
        attachedTo: { kind: 'wall', wallId, side, at: { x: u, y: bottom } },
      })
    },
    ceilingLamp(roomId: Id, x: number, y: number) {
      const item = make('ceiling-lamp')
      const height = level.rooms[roomId]?.ceilingHeight ?? defaults.wallHeight
      const position = { x, y: height - item.size.y, z: y }
      return add({ ...item, position, attachedTo: { kind: 'ceiling', roomId } })
    },
    /** On top of another item, `x` and `z` from its middle, before that one is turned. */
    on(itemId: Id, typeId: string, x: number, z: number, rotation = 0, more?: More) {
      const base = level.items[itemId]
      if (!base) throw new Error('Nothing to stand on')
      const turn = toRadians(base.rotationY)
      const offset: Vec3 = { x, y: base.size.y, z }
      return add({
        ...make(typeId, more),
        position: {
          x: base.position.x + x * Math.cos(turn) + z * Math.sin(turn),
          y: base.position.y + base.size.y,
          z: base.position.z - x * Math.sin(turn) + z * Math.cos(turn),
        },
        rotationY: base.rotationY + rotation,
        attachedTo: { kind: 'item', itemId, offset, rotation },
      })
    },
    /** A straight kitchen with everything in it. Returns the ids of its worktops. */
    kitchen(name: string, side: Side, [start, end]: [number, number], front: string): Id[] {
      const runs: KitchenRequest['runs'] = [{ wallId: wall(name).id, side, start, end }]
      const { items } = service('kitchen').layout({
        level,
        defaults,
        runs,
        appliances: ['sink', 'hob', 'oven', 'fridge'],
        wallUnits: true,
      })
      return items.flatMap((item) => {
        if (item.parts.front) item.parts.front = lookOf(front, item.parts.front)
        const id = add(item)
        const isTop = item.source.kind === 'catalogue' && item.source.typeId === 'kitchen.worktop'
        return isTop ? [id] : []
      })
    },
  }
}
