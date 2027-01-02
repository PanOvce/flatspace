import { beforeAll, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Id, Item, KitchenRequest, Level } from '@/contracts'
import { brokenReferences, newId, service } from '@/core'
import { box, editable, flat, size } from './flats.test.helper'

beforeAll(loadModules)

type Sample = Parameters<typeof editable>[0]
type Run = KitchenRequest['runs'][number]

/** Kitchens on every wall side of a room that has space for one, and on every corner. */
function possible(name: Sample) {
  const { level, project } = flat(name)
  const shapes = service('geometry').wallShapes(level, project.defaults)
  return Object.values(level.rooms).flatMap(({ wallSides }) => {
    const runs: Run[] = wallSides.map((side) => ({
      ...side,
      start: 0,
      end: shapes[side.wallId]?.length ?? 0,
    }))
    const pairs = runs.flatMap((a) => runs.filter((b) => b !== a).map((b) => [a, b]))
    return [...runs.map((run) => [run]), ...pairs].flatMap((chosen) => {
      for (const wallUnits of [true, false]) {
        const { items } = service('kitchen').layout({
          level,
          defaults: project.defaults,
          runs: chosen,
          wallUnits,
          appliances: ['sink'],
        })
        if (items.length) return [{ runs: chosen, items }]
      }
      return []
    })
  })
}

/** The flat `rectangle` with a kitchen, and a vase on its worktop. */
function withKitchen(runs: (level: Level) => Run[], name: Sample = 'rectangle') {
  const { level, project } = flat(name)
  const { items, problems } = service('kitchen').layout({
    level,
    defaults: project.defaults,
    runs: runs(level),
    wallUnits: true,
    appliances: ['sink'],
  })
  expect(problems).toEqual([])
  const all: Record<Id, Item> = Object.fromEntries(items.map((item) => [newId(), item]))
  const [worktop, top] = Object.entries(all).find(
    ([, { source }]) => source.kind === 'catalogue' && source.typeId === 'kitchen.worktop',
  ) as [Id, Item]
  all.vase = box({ ...top.position, y: 900 }, size(100, 200, 100), {
    rotationY: top.rotationY,
    attachedTo: { kind: 'item', itemId: worktop, offset: { x: 0, y: 40, z: 0 }, rotation: 0 },
  })
  const flatNow = editable(name, all)
  const groupId = items[0]?.groupId as Id
  return {
    ...flatNow,
    ids: Object.keys(all),
    fit: () => service('placement').kitchenFit(flatNow.level(), project.defaults, groupId),
  }
}

/** How each item moved. One kitchen in one piece has one answer. */
function moves(before: Record<Id, Item>, after: Record<Id, Item>) {
  const all = Object.entries(before).map(([id, { position, rotationY }]) => {
    const now = after[id] as Item
    return [
      now.position.x - position.x,
      now.position.y - position.y,
      now.position.z - position.z,
      // 180 and -180 are the same direction.
      (now.rotationY - rotationY) % 360,
    ].map((n) => Math.round(n * 10) / 10 + 0)
  })
  return [...new Set(all.map((move) => JSON.stringify(move)))].map((move) => JSON.parse(move))
}

/** The walls of `rectangle` as seen from inside, from the left. */
const sidesOf = (level: Level) => Object.values(level.rooms)[0]!.wallSides
const lengthOf = (level: Level, wallId: Id) => {
  const { from, to } = level.walls[wallId]!
  const [a, b] = [level.nodes[from]!, level.nodes[to]!]
  return Math.hypot(a.x - b.x, a.y - b.y)
}
const middleOf = (level: Level, wallId: Id) => {
  const { from, to } = level.walls[wallId]!
  return {
    x: (level.nodes[from]!.x + level.nodes[to]!.x) / 2,
    y: (level.nodes[from]!.y + level.nodes[to]!.y) / 2,
  }
}
/** Moves a wall into the room, or out of it. */
function push(level: Level, wallId: Id, by: number) {
  const at = middleOf(level, wallId)
  const others = Object.keys(level.walls).map((id) => middleOf(level, id))
  const centre = {
    x: others.reduce((sum, p) => sum + p.x, 0) / others.length,
    y: others.reduce((sum, p) => sum + p.y, 0) / others.length,
  }
  const far = Math.hypot(centre.x - at.x, centre.y - at.y)
  const { from, to } = level.walls[wallId]!
  for (const id of [from, to]) {
    level.nodes[id]!.x += ((centre.x - at.x) / far) * by
    level.nodes[id]!.y += ((centre.y - at.y) / far) * by
  }
}

/** A wall of `rectangle` that takes a short kitchen in its middle, and the walls beside it. */
function straight() {
  for (const index of [0, 1, 2, 3]) {
    const level = flat('rectangle').level
    const side = sidesOf(level)[index]!
    const length = lengthOf(level, side.wallId)
    const run = { ...side, start: length / 2 - 600, end: length / 2 + 600 }
    const { items } = service('kitchen').layout({
      level,
      defaults: flat('rectangle').project.defaults,
      runs: [run],
      wallUnits: true,
      appliances: ['sink'],
    })
    if (items.length) return { run, wallId: side.wallId }
  }
  throw new Error('No wall for a kitchen')
}

describe('a kitchen', () => {
  it('fits where it was built, on all samples', () => {
    let count = 0
    for (const name of ['rectangle', 'two-rooms', 'awkward', 'furnished'] as Sample[]) {
      for (const { items } of possible(name)) {
        const { level, project } = flat(name)
        level.items = Object.fromEntries(items.map((item) => [newId(), item]))
        const fit = service('placement').kitchenFit(
          level,
          project.defaults,
          items[0]!.groupId as Id,
        )
        expect(fit).toBe('fits')
        count++
      }
    }
    expect(count).toBeGreaterThan(8)
  })

  it('moves with its wall in one piece and one undo step, with what stands on it', () => {
    const { run, wallId } = straight()
    const kitchen = withKitchen(() => [run])
    const before = kitchen.level().items
    kitchen.edit((level) => push(level, wallId, 400))
    const [move, ...others] = moves(before, kitchen.level().items)
    expect(others).toEqual([])
    expect(Math.hypot(move[0], move[2])).toBeCloseTo(400, 0)
    expect([move[1], move[3]]).toEqual([0, 0])
    expect(kitchen.fit()).toBe('fits')
    expect(brokenReferences(kitchen.level())).toEqual([])
    kitchen.store.undo()
    expect(kitchen.level().items).toEqual(before)
  })

  it('turns with its wall', () => {
    const { run, wallId } = straight()
    const kitchen = withKitchen(() => [run])
    const before = kitchen.level().items
    kitchen.edit((level) => {
      const at = middleOf(level, wallId)
      const node = level.nodes[level.walls[wallId]!.from]!
      // Outwards, so that there is room.
      const centre = Object.values(level.nodes).reduce(
        (s, n) => ({ x: s.x + n.x / 4, y: s.y + n.y / 4 }),
        { x: 0, y: 0 },
      )
      const far = Math.hypot(at.x - centre.x, at.y - centre.y)
      node.x += ((at.x - centre.x) / far) * 500
      node.y += ((at.y - centre.y) / far) * 500
    })
    const turns = new Set(moves(before, kitchen.level().items).map((move) => Math.abs(move[3])))
    expect(turns.size).toBe(1)
    expect([...turns][0]).toBeGreaterThan(3)
    expect(kitchen.fit()).toBe('fits')
  })

  it('stays when other walls move, until one of them needs its place', () => {
    const { run, wallId } = straight()
    const kitchen = withKitchen(() => [run])
    const before = kitchen.level().items
    const beside = Object.entries(kitchen.level().walls).filter(([id, wall]) => {
      const own = kitchen.level().walls[wallId]!
      return id !== wallId && [wall.from, wall.to].some((n) => n === own.from || n === own.to)
    })
    const opposite = Object.keys(kitchen.level().walls).find(
      (id) => id !== wallId && !beside.some(([other]) => other === id),
    ) as Id
    kitchen.edit((level) => push(level, opposite, 300))
    kitchen.edit((level) => push(level, beside[0]![0], 200))
    kitchen.edit((level) => push(level, beside[1]![0], -200))
    expect(moves(before, kitchen.level().items)).toEqual([[0, 0, 0, 0]])
    const free = lengthOf(kitchen.level(), wallId) / 2 - 600
    kitchen.edit((level) => push(level, beside[0]![0], free))
    const [move, ...others] = moves(before, kitchen.level().items)
    expect(others).toEqual([])
    expect(Math.hypot(move[0], move[2])).toBeGreaterThan(10)
    expect(kitchen.fit()).toBe('fits')
  })

  it('stays where it is when its wall is deleted, upper cabinets too', () => {
    const { run, wallId } = straight()
    const kitchen = withKitchen(() => [run])
    const before = kitchen.level().items
    kitchen.edit((level) => void delete level.walls[wallId])
    expect(moves(before, kitchen.level().items)).toEqual([[0, 0, 0, 0]])
    expect(Object.values(kitchen.level().items).some((i) => i.attachedTo?.kind === 'wall')).toBe(
      false,
    )
  })

  it('follows a thicker wall', () => {
    const { run, wallId } = straight()
    const kitchen = withKitchen(() => [run])
    const before = kitchen.level().items
    kitchen.edit((level) => void (level.walls[wallId]!.thickness += 100))
    const [move, ...others] = moves(before, kitchen.level().items)
    expect(others).toEqual([])
    expect(Math.hypot(move[0], move[2])).toBeCloseTo(50, 0)
  })

  it('is left alone when it was moved by hand in the same edit', () => {
    const { run, wallId } = straight()
    const kitchen = withKitchen(() => [run])
    const before = kitchen.level().items
    kitchen.edit((level) => {
      push(level, wallId, 300)
      for (const item of Object.values(level.items)) {
        if (item.attachedTo) continue
        item.position.x += 7
      }
    })
    const floor = Object.entries(before).filter(([, item]) => !item.attachedTo)
    for (const [id, was] of floor) {
      expect(kitchen.item(id).position.x).toBeCloseTo(was.position.x + 7, 2)
    }
  })
})

describe('an L-shaped kitchen', () => {
  const corner = () => possible('rectangle').find(({ runs }) => runs.length === 2)!

  it('follows each of its walls and stays at the corner', () => {
    const { runs } = corner()
    for (const { wallId } of runs) {
      const kitchen = withKitchen(() => runs)
      const before = kitchen.level().items
      // Outwards, so that the other leg keeps its room.
      kitchen.edit((level) => push(level, wallId, -300))
      const [move, ...others] = moves(before, kitchen.level().items)
      expect(others).toEqual([])
      expect(Math.hypot(move[0], move[2])).toBeCloseTo(300, 0)
      expect(['fits', 'opening']).toContain(kitchen.fit())
    }
  })

  it('keeps its sizes and says so when it has no room any more', () => {
    const { runs } = corner()
    const kitchen = withKitchen(() => runs)
    const before = kitchen.level().items
    kitchen.edit((level) => push(level, runs[0]!.wallId, 600))
    expect(moves(before, kitchen.level().items)).toHaveLength(1)
    for (const [id, { size }] of Object.entries(before)) expect(kitchen.item(id).size).toEqual(size)
    expect(kitchen.fit()).not.toBe('fits')
  })
})
