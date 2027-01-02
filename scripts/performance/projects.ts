/** Generated projects for measuring. The same call always gives the same project. */
import type { Id, Item, ItemType, Project } from '@/contracts'
import { paintedPart } from '@/core'
import { build, type Sketch } from '../../fixtures/build'

const ROOM = { x: 5000, y: 4000 }
const COLORS = ['#b9654a', '#5b8a72', '#3f5f8f', '#d9c27a', '#8d6b94', '#e6e1d8', '#4c5154']

export type Model = { assetId: Id; size: Item['size'] }

/** Rooms in a grid, with windows outside and doors or openings between them. */
function flat(name: string, columns: number, rows: number): Sketch {
  const sketch: Required<Omit<Sketch, 'columns'>> = {
    name,
    nodes: {},
    walls: [],
    rooms: {},
    openings: {},
    items: {},
  }
  const node = (c: number, r: number) => `n${c}_${r}`
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= columns; c++) {
      sketch.nodes[node(c, r)] = [c * ROOM.x, r * ROOM.y]
      if (c < columns) {
        const wallId = `${node(c, r)}-${node(c + 1, r)}`
        const outside = r === 0 || r === rows
        sketch.walls.push([node(c, r), node(c + 1, r), { thickness: outside ? 300 : 120 }])
        sketch.openings[`h${c}_${r}`] = outside
          ? { wallId, kind: 'window', offset: 1500, width: 2000 }
          : { wallId, kind: 'door', offset: 2000 }
      }
      if (r < rows) {
        const outside = c === 0 || c === columns
        sketch.walls.push([node(c, r), node(c, r + 1), { thickness: outside ? 300 : 120 }])
        if (!outside) {
          const wallId = `${node(c, r)}-${node(c, r + 1)}`
          sketch.openings[`v${c}_${r}`] = { wallId, kind: 'opening', offset: 1500 }
        }
      }
      if (r < rows && c < columns) {
        const around = [node(c, r), node(c, r + 1), node(c + 1, r + 1), node(c + 1, r)]
        sketch.rooms[`room${c}_${r}`] = { around, name: `Room ${r * columns + c + 1}` }
      }
    }
  }
  return sketch
}

/** Spreads `count` things over the rooms; the number of a thing decides its room and place. */
function place(index: number, columns: number, rows: number) {
  const rooms = columns * rows
  const room = index % rooms
  const slot = Math.floor(index / rooms) * 7
  return {
    x: (room % columns) * ROOM.x + 800 + (slot % 5) * 850,
    z: Math.floor(room / columns) * ROOM.y + 800 + (Math.floor(slot / 5) % 4) * 800,
  }
}

const heights = { floor: 0, surface: 750, wall: 1300, ceiling: undefined }

function catalogueItem(type: ItemType, index: number, x: number, z: number): Item {
  const scale = [1, 0.9, 1.1][index % 3] as number
  const size = { x: type.size.x * scale, y: type.size.y, z: type.size.z * scale }
  const part = type.parts[0]
  return {
    source: { kind: 'catalogue', typeId: type.id },
    position: { x, y: heights[type.mount] ?? 2600 - size.y, z },
    rotationY: (index % 4) * 90,
    size,
    // Lamps and every fourth item keep the look they come with.
    parts:
      part && !type.light && index % 4
        ? { [part.id]: paintedPart(COLORS[index % COLORS.length] as string) }
        : {},
  }
}

function furnish(sketch: Sketch, items: Item[]): Project {
  sketch.items = Object.fromEntries(items.map((item, i) => [`item${i}`, item]))
  return { ...build(sketch), id: `performance-${sketch.name}`, sun: { ...SUN } }
}
const SUN = { elevation: 35, direction: 200, strength: 1 }

const spread = (types: ItemType[], count: number, columns: number, rows: number) =>
  Array.from({ length: count }, (_, i) => {
    const { x, z } = place(i, columns, rows)
    return catalogueItem(types[i % types.length] as ItemType, i, x, z)
  })

/** 100 items of every type there is, in six rooms. */
export const mixed = (types: ItemType[]) => furnish(flat('mixed', 3, 2), spread(types, 100, 3, 2))

/** 20 items with two lamps among them, as somebody has who just started. */
export function small(types: ItemType[]) {
  const light = types.filter((type) => type.light).slice(0, 2)
  const others = types.filter((type) => !type.light)
  const items = [...spread(others, 18, 2, 1), ...spread(light, 2, 2, 1)]
  return furnish(flat('small', 2, 1), items)
}

/** 60 lamps and nothing else, at night. */
export function lamps(types: ItemType[]) {
  const light = types.filter((type) => type.light)
  const project = furnish(flat('lamps', 3, 2), spread(light, 60, 3, 2))
  project.sun.elevation = -30
  return project
}

/** 60 copies of a model with many parts and 6 copies of one with many triangles. */
export function imported(parts: Model, heavy: Model) {
  const items = Array.from({ length: 66 }, (_, i): Item => {
    const { assetId, size } = i < 6 ? heavy : parts
    const { x, z } = place(i, 3, 2)
    return {
      source: { kind: 'model', assetId, mount: 'floor' },
      position: { x, y: 0, z },
      rotationY: (i % 4) * 90,
      size,
      parts: {},
    }
  })
  return furnish(flat('imported', 3, 2), items)
}

/** 48 rooms with 500 items. */
export const large = (types: ItemType[]) => furnish(flat('large', 8, 6), spread(types, 500, 8, 6))
