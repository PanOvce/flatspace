/** What happens to walls, rooms and everything on them when the plan is edited. */
import { beforeAll, describe, expect, it } from 'vitest'
import type { Attachment, Level, Opening } from '@/contracts'
import {
  activeLevel,
  createProjectStore,
  defaultWallFinish,
  emptyProject,
  moduleContext,
  paint,
  service,
} from '@/core'
import module from './module'
import { addWalls, box, drawn, placeOnWall } from './test-kit'

beforeAll(() => module.setup(moduleContext))

const window = (wallId: string, offset: number, width = 1000): Opening => ({
  wallId,
  kind: 'window',
  offset,
  width,
  height: 1000,
  sill: 900,
  parts: {},
})
const item = (attachedTo: Attachment, x = 0, z = 0) => ({
  source: { kind: 'catalogue' as const, typeId: 'x' },
  position: { x, y: 0, z },
  rotationY: 0,
  size: { x: 1, y: 1, z: 1 },
  parts: {},
  attachedTo,
})
const areas = (level: Level) =>
  Object.values(service('geometry').roomShapes(level))
    .map(({ area }) => Math.round(area))
    .sort((a, b) => a - b)
const lineFrom = (level: Level, wallId: string) => {
  const { from, to } = level.walls[wallId]!
  return [level.nodes[from], level.nodes[to]]
}

describe('splitting walls', () => {
  it('makes a corner where two walls cross', () => {
    const { level } = drawn({
      h: [
        [0, 0],
        [4000, 0],
      ],
      v: [
        [1000, -1000],
        [1000, 2000],
      ],
    })
    const { walls, nodes } = level()
    expect(Object.keys(walls)).toHaveLength(4)
    expect(Object.keys(nodes)).toHaveLength(5)
    expect(Object.values(nodes)).toContainEqual({ x: 1000, y: 0 })
  })

  it('uses one corner where three walls cross', () => {
    const { level } = drawn({
      a: [
        [-1000, 0],
        [1000, 0],
      ],
      b: [
        [0, -1000],
        [0, 1000],
      ],
      c: [
        [-1000, -1000],
        [1000, 1000],
      ],
    })
    expect(Object.keys(level().nodes)).toHaveLength(7)
    expect(Object.keys(level().walls)).toHaveLength(6)
  })

  it('joins corners at the same place, and keeps the one that was there', () => {
    const { store, level } = drawn({
      a: [
        [0, 0],
        [1000, 0],
      ],
    })
    store.edit('b', (draft) =>
      addWalls(draft, {
        b: [
          [1000.4, 0.3],
          [1000, 1000],
        ],
      }),
    )
    expect(level().walls.b?.from).toBe('a1')
    expect(level().nodes.a1).toEqual({ x: 1000, y: 0 })
    store.edit('drag', (draft) => void (draft.nodes.b1 = { x: 0, y: 0 }))
    expect(Object.keys(level().walls)).toEqual(['a'])
  })

  it('drops walls without length and walls drawn twice', () => {
    const { store, level } = drawn(box('r', [0, 0], [4000, 3000]))
    const before = level()
    store.edit('again', (draft) =>
      addWalls(draft, {
        zero: [
          [9, 9],
          [9, 9],
        ],
        twice: [
          [4000, 0],
          [0, 0],
        ],
        part: [
          [1000, 3000],
          [2000, 3000],
        ],
      }),
    )
    expect(Object.keys(level().walls)).toHaveLength(6)
    expect(areas(level())).toEqual(areas(before))
    expect(level().walls.twice).toBeUndefined()
  })

  it('removes the tip of a wall that ends inside the wall it crosses', () => {
    const { level } = drawn({
      h: [
        [0, 0],
        [4000, 0],
      ],
      v: [
        [1000, 2000],
        [1000, -40],
      ],
    })
    expect(Object.keys(level().walls)).toHaveLength(3)
  })

  const split = (at: number, edit: (level: Level) => void) => {
    const { store, level } = drawn({ w: [[0, 0], [4000, 0], { height: 1100 }] })
    store.edit('prepare', edit)
    store.edit('split', (draft) =>
      addWalls(draft, {
        t: [
          [at, 0],
          [at, 2000],
        ],
      }),
    )
    const rest = Object.keys(level().walls).find((id) => id !== 'w' && id !== 't')!
    return { level: level(), rest }
  }

  it('moves openings to the right piece', () => {
    const { level, rest } = split(2000, (draft) => {
      draft.openings.first = window('w', 500)
      draft.openings.second = window('w', 2500)
    })
    expect(level.openings.first).toMatchObject({ wallId: 'w', offset: 500, width: 1000 })
    expect(level.openings.second).toMatchObject({ wallId: rest, offset: 500, width: 1000 })
    expect(level.walls[rest]?.height).toBe(1100)
    expect(lineFrom(level, rest)).toEqual([
      { x: 2000, y: 0 },
      { x: 4000, y: 0 },
    ])
  })

  it('pushes an opening across the split into the piece with more of it', () => {
    const { level, rest } = split(2000, (draft) => void (draft.openings.o = window('w', 1700)))
    // Clear of the joining wall, which is 100 thick.
    expect(level.openings.o).toMatchObject({ wallId: rest, offset: 50, width: 1000 })
    const other = split(2000, (draft) => void (draft.openings.o = window('w', 1300))).level
    expect(other.openings.o).toMatchObject({ wallId: 'w', offset: 950, width: 1000 })
  })

  it('makes an opening narrower only when there is no room for it', () => {
    const { level } = split(2000, (draft) => {
      draft.openings.wide = window('w', 1100, 1800)
      draft.openings.beside = window('w', 300, 700)
    })
    expect(level.openings.beside).toMatchObject({ wallId: 'w', offset: 300 })
    expect(level.openings.wide).toMatchObject({ wallId: 'w', offset: 1000, width: 950 })
  })

  it('keeps attached items and zones where they are, on both sides', () => {
    const zone = (from: number, to: number) => ({
      from: { x: from, y: 0 },
      to: { x: to, y: 1200 },
      use: paint('#123456'),
    })
    const { level, rest } = split(1000, (draft) => {
      for (const side of ['left', 'right'] as const) {
        draft.walls.w![side] = { base: paint('#abcdef'), zones: [zone(500, 2500)] }
        for (const x of [400, 3500]) {
          draft.items[`${side}${x}`] = item({ kind: 'wall', wallId: 'w', side, at: { x, y: 7 } })
        }
      }
    })
    for (const [id, x] of Object.entries({
      right400: 400,
      right3500: 3500,
      left400: 3600,
      left3500: 500,
    })) {
      const to = level.items[id]?.attachedTo
      if (to?.kind !== 'wall') throw new Error('not attached')
      expect(to.wallId).toBe(x < 1000 ? 'w' : rest)
      expect(to.at.y).toBe(7)
      expect(placeOnWall(level, to.wallId, to.side, to.at.x).x).toBeCloseTo(x)
    }
    // On the right the zone covers 500 to 2500 of the plan, on the left 1500 to 3500.
    expect(level.walls.w?.right.zones).toEqual([zone(500, 1000)])
    expect(level.walls[rest]?.right.zones).toEqual([zone(0, 1500)])
    expect(level.walls.w?.left.zones).toEqual([])
    expect(level.walls[rest]?.left.zones).toEqual([zone(500, 2500)])
    expect(level.walls[rest]?.left.base).toEqual(paint('#abcdef'))
  })

  it('turns openings and sides around when a duplicate ran the other way', () => {
    const { store, level } = drawn({
      a: [
        [0, 0],
        [3000, 0],
      ],
      b: [
        [3000, 2000],
        [0, 2000],
      ],
    })
    store.edit('hang', (draft) => {
      draft.openings.door = { ...window('b', 500, 800), kind: 'door', sill: 0, swing: 'left-in' }
      draft.items.i = item({ kind: 'wall', wallId: 'b', side: 'left', at: { x: 700, y: 0 } })
    })
    store.edit('collapse', (draft) => {
      draft.nodes.b0 = { x: 3000, y: 0 }
      draft.nodes.b1 = { x: 0, y: 0 }
    })
    expect(Object.keys(level().walls)).toEqual(['a'])
    expect(level().openings.door).toMatchObject({ wallId: 'a', offset: 1700, swing: 'right-out' })
    expect(level().items.i?.attachedTo).toMatchObject({
      wallId: 'a',
      side: 'right',
      at: { x: 700 },
    })
  })
})

describe('rooms', () => {
  const house = () => {
    const made = drawn(box('r', [0, 0], [6000, 3000]))
    const [id = ''] = Object.keys(made.level().rooms)
    made.store.edit('name', (level) => {
      Object.assign(level.rooms[id]!, { name: 'Den', ceilingHeight: 2900 })
      level.rooms[id]!.floor.base = paint('#111111')
    })
    return { ...made, id }
  }

  it.each([1000, 5000])('keep the larger part when split at %d', (x) => {
    const { store, level, id } = house()
    store.edit('split', (draft) =>
      addWalls(draft, {
        t: [
          [x, 0],
          [x, 3000],
        ],
      }),
    )
    const { rooms } = level()
    expect(Object.keys(rooms)).toHaveLength(2)
    expect(rooms[id]?.name).toBe('Den')
    expect(service('geometry').roomShapes(level())[id]?.area).toBe(4900 * 2900)
    const other = Object.entries(rooms).find(([key]) => key !== id)![1]
    expect(other).toMatchObject({ name: '', ceilingHeight: 2900 })
    expect(other.floor.base).toEqual(paint('#111111'))
  })

  it('keep the larger part even when the smaller one gets more walls', () => {
    const { store, level, id } = house()
    store.edit('niche', (draft) =>
      addWalls(draft, {
        a: [
          [6000, 1000],
          [5500, 1100],
        ],
        b: [
          [5500, 1100],
          [5300, 1500],
        ],
        c: [
          [5300, 1500],
          [5500, 1900],
        ],
        d: [
          [5500, 1900],
          [6000, 2000],
        ],
      }),
    )
    expect(service('geometry').roomShapes(level())[id]?.area).toBeGreaterThan(1.5e7)
  })

  it('do not swap when the wall between them moves a long way', () => {
    const { store, level, id } = house()
    store.edit('split', (draft) =>
      addWalls(draft, {
        t: [
          [5000, 0],
          [5000, 3000],
        ],
      }),
    )
    const other = Object.keys(level().rooms).find((key) => key !== id)!
    store.edit('move', (draft) => {
      const { from, to } = draft.walls.t!
      draft.nodes[from]!.x = 500
      draft.nodes[to]!.x = 500
    })
    const shapes = service('geometry').roomShapes(level())
    expect(shapes[id]?.area).toBe(400 * 2900)
    expect(shapes[other]?.area).toBe(5400 * 2900)
  })

  it('merge into the one that shares most', () => {
    const { store, level, id } = house()
    store.edit('split', (draft) =>
      addWalls(draft, {
        t: [
          [2000, 0],
          [2000, 3000],
        ],
      }),
    )
    store.edit('merge', (draft) => void delete draft.walls.t)
    expect(Object.keys(level().rooms)).toEqual([id])
    expect(level().rooms[id]?.name).toBe('Den')
  })

  it('may stand inside each other, several levels deep', () => {
    const { level } = drawn({
      ...box('a', [0, 0], [9000, 9000]),
      ...box('b', [1000, 1000], [8000, 8000]),
      ...box('c', [2000, 2000], [7000, 7000]),
    })
    expect(areas(level())).toEqual([6900 ** 2 - 5100 ** 2, 4900 ** 2, 8900 ** 2 - 7100 ** 2])
  })

  it('give a cabin built inside them their finishes, and keep their own id', () => {
    const { store, level, id } = house()
    store.edit('cabin', (draft) => addWalls(draft, box('c', [2000, 1000], [3000, 2000])))
    const [other] = Object.keys(level().rooms).filter((key) => key !== id)
    expect(level().rooms[other!]?.floor.base).toEqual(paint('#111111'))
    const shapes = service('geometry').roomShapes(level())
    expect(shapes[id]?.area).toBe(5900 * 2900 - 1100 ** 2)
    expect(shapes[other!]?.area).toBe(900 ** 2)
  })

  it('count free-standing, dangling and almost closing walls', () => {
    const inside = (lines: Parameters<typeof addWalls>[1]) =>
      areas(drawn({ ...box('r', [0, 0], [4000, 3000]), ...lines }).level())
    const whole = 3900 * 2900
    expect(
      inside({
        free: [
          [1000, 1000],
          [2000, 1000],
        ],
      }),
    ).toEqual([whole - 1000 * 100])
    expect(
      inside({
        dangling: [
          [1000, 0],
          [1000, 1000],
        ],
      }),
    ).toEqual([whole - 950 * 100])
    // Ends at the faces of the walls instead of their centre lines: still one room.
    expect(
      inside({
        almost: [
          [1000, 50],
          [1000, 2950],
        ],
      }),
    ).toEqual([whole - 2900 * 100])
  })

  it('are not made from the gap between two walls', () => {
    expect(areas(drawn(box('r', [0, 0], [4000, 90])).level())).toEqual([])
  })

  it('keep their lamps when they are split or merged', () => {
    const { store, level, id } = house()
    store.edit('lamp', (draft) => {
      draft.items.lamp = item({ kind: 'ceiling', roomId: id }, 500, 1500)
    })
    store.edit('split', (draft) =>
      addWalls(draft, {
        t: [
          [1000, 0],
          [1000, 3000],
        ],
      }),
    )
    const attached = level().items.lamp?.attachedTo
    expect(attached?.kind === 'ceiling' && attached.roomId).not.toBe(id)
    store.edit('merge', (draft) => void delete draft.walls.t)
    expect(level().items.lamp?.attachedTo).toEqual({ kind: 'ceiling', roomId: id })
  })
})

describe('speed and redrawing', () => {
  /** 7 x 7 rooms need 8 + 8 long walls, cut into 112 pieces. */
  const grid = () => {
    const lines: Parameters<typeof addWalls>[1] = {}
    for (let i = 0; i <= 7; i++) {
      lines[`h${i}`] = [
        [0, i * 3000],
        [21000, i * 3000],
      ]
      lines[`v${i}`] = [
        [i * 3000, 0],
        [i * 3000, 21000],
      ]
    }
    return lines
  }

  it('edits a flat of 112 walls well within a frame', () => {
    const { store, level } = drawn(grid())
    expect(Object.keys(level().walls)).toHaveLength(112)
    const geometry = service('geometry')
    const nodeId = Object.entries(level().nodes).find(([, p]) => p.x === 9000 && p.y === 9000)![0]
    const gesture = store.beginGesture('drag')
    const times: number[] = []
    for (let i = 0; i < 60; i++) {
      const start = performance.now()
      gesture.update((draft) => void (draft.nodes[nodeId] = { x: 9000 + i * 7, y: 9000 - i * 3 }))
      geometry.wallShapes(level(), store.getState().project.defaults)
      geometry.roomShapes(level())
      times.push(performance.now() - start)
    }
    gesture.commit()
    const median = times.sort((a, b) => a - b)[30]!
    console.info(
      `edit of 112 walls: median ${median.toFixed(1)} ms, worst ${times.at(-1)?.toFixed(1)}`,
    )
    // Generous, because other work may run at the same time.
    expect(median).toBeLessThan(16)
  })

  it('keeps the shapes that did not change', () => {
    const { store, level } = drawn(grid())
    const geometry = service('geometry')
    const { defaults } = store.getState().project
    const before = geometry.wallShapes(level(), defaults)
    const rooms = geometry.roomShapes(level())
    store.edit('item', (draft) => {
      draft.items.i = { ...item({ kind: 'ceiling', roomId: 'x' }), attachedTo: undefined }
    })
    expect(geometry.wallShapes(level(), defaults)).toBe(before)
    expect(geometry.roomShapes(level())).toBe(rooms)
    store.edit('move', (draft) => void (Object.values(draft.nodes)[0]!.x += 20))
    const after = geometry.wallShapes(level(), defaults)
    const same = Object.keys(after).filter((id) => after[id] === before[id])
    expect(same.length).toBeGreaterThan(100)
  })

  it('leaves the plan alone when only furniture moves', () => {
    const store = createProjectStore(emptyProject())
    store.edit('wall', (level) => {
      level.nodes = { a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } }
      level.walls.w = {
        from: 'a',
        to: 'b',
        thickness: 100,
        left: defaultWallFinish(),
        right: defaultWallFinish(),
      }
    })
    const before = activeLevel(store.getState().project)
    store.edit('item', (level) => void (level.items.i = item({ kind: 'ceiling', roomId: 'x' })))
    expect(activeLevel(store.getState().project).walls).toBe(before.walls)
  })
})
