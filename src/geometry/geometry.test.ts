import { samples } from '@fixtures'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Level, Point } from '@/contracts'
import {
  activeLevel,
  createProjectStore,
  defaultWallFinish,
  emptyProject,
  moduleContext,
  service,
} from '@/core'
import module from './module'
import { findFaces } from './rooms'
import { signedArea } from './vector'

beforeAll(() => module.setup(moduleContext))

const sides = (level: Level) =>
  findFaces(level)
    .map((face) =>
      face.wallSides
        .map((s) => `${s.wallId}:${s.side}`)
        .sort()
        .join(),
    )
    .sort()

const addWall = (level: Level, id: string, from: string, to: string) => {
  level.walls[id] = {
    from,
    to,
    thickness: 100,
    left: defaultWallFinish(),
    right: defaultWallFinish(),
  }
}

describe.each(Object.entries(samples))('geometry of %s', (_, create) => {
  const level = activeLevel(create())
  const { defaults } = create()

  it('finds exactly the rooms in the sample', () => {
    const saved = Object.values(level.rooms).map((room) =>
      room.wallSides
        .map((s) => `${s.wallId}:${s.side}`)
        .sort()
        .join(),
    )
    expect(sides(level)).toEqual(saved.sort())
  })

  it('has a shape for every room, with a label inside it', () => {
    const geometry = service('geometry')
    const shapes = geometry.roomShapes(level)
    expect(Object.keys(shapes)).toEqual(Object.keys(level.rooms))
    for (const shape of Object.values(shapes)) {
      expect(shape.area).toBeGreaterThan(1e6)
      expect(geometry.roomAt(level, shape.centre)).toBeDefined()
    }
  })

  it('has finite wall shapes whose blocks fill the wall', () => {
    const shapes = service('geometry').wallShapes(level, defaults)
    for (const [id, shape] of Object.entries(shapes)) {
      const all = shape.outline.flatMap((p: Point) => [p.x, p.y])
      expect(all.every(Number.isFinite)).toBe(true)
      expect(Math.abs(signedArea(shape.outline))).toBeGreaterThan(0)
      const solid = shape.blocks.reduce((sum, b) => sum + (b.end - b.start) * (b.top - b.bottom), 0)
      const holes = Object.values(level.openings)
        .filter((o) => o.wallId === id)
        .reduce((sum, o) => sum + o.width * (Math.min(shape.height, o.sill + o.height) - o.sill), 0)
      expect(solid + holes).toBeCloseTo(shape.length * shape.height, 3)
    }
  })
})

describe('rooms follow the walls', () => {
  const draw = () => {
    const store = createProjectStore(emptyProject())
    store.edit('room', (level) => {
      level.nodes = {
        a: { x: 0, y: 0 },
        b: { x: 4000, y: 0 },
        c: { x: 4000, y: 3000 },
        d: { x: 0, y: 3000 },
      }
      addWall(level, 'ab', 'a', 'b')
      addWall(level, 'bc', 'b', 'c')
      addWall(level, 'cd', 'c', 'd')
      addWall(level, 'da', 'd', 'a')
    })
    return store
  }
  const levelOf = (store: ReturnType<typeof draw>) => activeLevel(store.getState().project)

  it('measures the floor between the inner wall faces', () => {
    const level = levelOf(draw())
    const [shape] = Object.values(service('geometry').roomShapes(level))
    expect(shape?.area).toBeCloseTo(3900 * 2900)
  })

  it('splits walls and the room when a wall is drawn across, and keeps the name', () => {
    const store = draw()
    const [roomId = ''] = Object.keys(levelOf(store).rooms)
    store.edit('name', (level) => void (level.rooms[roomId]!.name = 'Den'))
    store.edit('divide', (level) => {
      level.nodes.p = { x: 1000, y: 0 }
      level.nodes.q = { x: 1000, y: 3000 }
      addWall(level, 'pq', 'p', 'q')
    })
    const level = levelOf(store)
    expect(Object.keys(level.walls)).toHaveLength(7)
    expect(Object.keys(level.rooms)).toHaveLength(2)
    const shapes = service('geometry').roomShapes(level)
    expect(shapes[roomId]?.area).toBeCloseTo(2900 * 2900)
    expect(level.rooms[roomId]?.name).toBe('Den')
    store.undo()
    expect(Object.keys(levelOf(store).walls)).toHaveLength(4)
  })

  it('removes the room when a wall is deleted', () => {
    const store = draw()
    store.edit('delete', (level) => void delete level.walls.ab)
    expect(levelOf(store).rooms).toEqual({})
  })
})

describe('walking', () => {
  it('stops at walls and passes an open door', () => {
    const level = activeLevel(samples['two-rooms']())
    const { walk } = service('geometry')
    const options = { radius: 200, openDoors: {} }
    // The door `inner` is in wall g-d, at y = 3000 and x from 3900 to 4700.
    const from = { x: 4300, y: 3500 }
    const to = { x: 4300, y: 3100 }
    expect(walk(level, from, to, options)).toEqual(from)
    expect(walk(level, from, to, { ...options, openDoors: { inner: true } })).toEqual(to)
  })
})
