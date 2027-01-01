import type { Id, Item, Level, Opening, Project, Room, Wall } from '@/contracts'
import {
  activeLevel,
  defaultCeilingFinish,
  defaultFloorFinish,
  defaultWallFinish,
  emptyProject,
  paintedPart,
} from '@/core'

/** Describes a flat by node names. Walls get the id `a-b`, from `a` to `b`. */
export type Sketch = {
  name: string
  nodes: Record<Id, [x: number, y: number]>
  walls: (readonly [from: Id, to: Id, options?: Partial<Wall>])[]
  /** Nodes round the room, counter-clockwise on the plan (y down). */
  rooms: Record<Id, { around: Id[] } & Partial<Room>>
  openings?: Record<Id, Partial<Opening> & Pick<Opening, 'wallId' | 'kind' | 'offset'>>
  items?: Record<Id, Partial<Item> & Pick<Item, 'position' | 'size'>>
  columns?: Level['columns']
}

const openingSizes = {
  door: { width: 800, height: 2000, sill: 0, swing: 'left-in' },
  window: { width: 1200, height: 1300, sill: 900 },
  opening: { width: 1000, height: 2100, sill: 0 },
} as const

export function build(sketch: Sketch): Project {
  const project: Project = { ...emptyProject(sketch.name), id: `sample-${sketch.name}` }
  const level = activeLevel(project)
  const { wallHeight, wallThickness } = project.defaults
  for (const [id, [x, y]] of Object.entries(sketch.nodes)) level.nodes[id] = { x, y }
  for (const [from, to, options] of sketch.walls) {
    level.walls[`${from}-${to}`] = {
      from,
      to,
      thickness: wallThickness,
      left: defaultWallFinish(),
      right: defaultWallFinish(),
      ...options,
    }
  }
  for (const [id, { around, ...options }] of Object.entries(sketch.rooms)) {
    level.rooms[id] = {
      name: '',
      ceilingHeight: wallHeight,
      floor: defaultFloorFinish(),
      ceiling: defaultCeilingFinish(),
      ...options,
      wallSides: around.map((from, i) => {
        const to = around[(i + 1) % around.length]
        if (level.walls[`${from}-${to}`]) return { wallId: `${from}-${to}`, side: 'left' }
        if (level.walls[`${to}-${from}`]) return { wallId: `${to}-${from}`, side: 'right' }
        throw new Error(`${sketch.name}: no wall between ${from} and ${to}`)
      }),
    }
  }
  for (const [id, opening] of Object.entries(sketch.openings ?? {})) {
    level.openings[id] = { ...openingSizes[opening.kind], parts: {}, ...opening }
  }
  for (const [id, item] of Object.entries(sketch.items ?? {})) {
    level.items[id] = {
      source: { kind: 'catalogue', typeId: 'catalogue.placeholder' },
      rotationY: 0,
      parts: { body: paintedPart('#b9c4c9') },
      ...item,
    }
  }
  Object.assign(level.columns, sketch.columns)
  return project
}
