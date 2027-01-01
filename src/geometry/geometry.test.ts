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
import { findFaces } from './graph'
import module from './module'
import { signedArea } from './vector'

beforeAll(() => module.setup(moduleContext))

const sides = (level: Level) =>
  findFaces(level)
    .map((face) =>
      face.halves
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

it('cuts the free-standing room out of the one around it', () => {
  const level = activeLevel(samples.awkward())
  const geometry = service('geometry')
  const { hall, core } = geometry.roomShapes(level)
  expect(hall?.holes).toHaveLength(1)
  // The outside of `core`: 1500 x 1500 between centre lines, 120 thick.
  expect(Math.abs(signedArea(hall!.holes[0]!))).toBeCloseTo(1620 * 1620)
  expect(hall!.area).toBeCloseTo(signedArea(hall!.outline) - 1620 * 1620)
  expect(core?.area).toBeCloseTo(1380 * 1380)
  expect(geometry.roomAt(level, { x: 1750, y: 5250 })).toBe('core')
  expect(geometry.roomAt(level, { x: 1000, y: 5250 })).toBeUndefined()
  expect(geometry.roomAt(level, { x: 3500, y: 5250 })).toBe('hall')
  // `core` has a lower ceiling, but its walls stand in the hall.
  expect(geometry.wallShapes(level, { wallHeight: 2600, wallThickness: 120 })['p-q']?.height).toBe(
    3000,
  )
})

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
