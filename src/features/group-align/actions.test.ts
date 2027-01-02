import { samples } from '@fixtures'
import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Item, Level } from '@/contracts'
import { activeLevel, defaultWallFinish, editorStore, projectStore, select, service } from '@/core'
import { align, inspect, regroup } from './actions'
import { obstructionTest } from './outline'

beforeAll(loadModules)
const level = () => activeLevel(projectStore.getState().project)
const pick = (...ids: string[]) => select(...ids.map((id) => ({ kind: 'item' as const, id })))
function box(x: number, z: number, extra: Partial<Item> = {}): Item {
  return {
    source: { kind: 'catalogue', typeId: 'catalogue.placeholder' },
    parts: {},
    position: { x, y: 0, z },
    size: { x: 400, y: 400, z: 200 },
    rotationY: 0,
    ...extra,
  }
}
function start(items: Level['items'], columns: Level['columns'] = {}) {
  const project = samples.rectangle()
  Object.assign(activeLevel(project), { items, columns })
  projectStore.load(project)
  editorStore.setState({ notice: null })
  pick(...Object.keys(items))
}
it.each(Object.entries(samples))('groups, merges and ungroups in %s', (_, make) => {
  const project = make()
  activeLevel(project).items = {
    a: box(500, 500),
    b: box(1000, 500),
    c: box(1500, 500, { groupId: 'old' }),
    d: box(2000, 500, { groupId: 'old' }),
  }
  projectStore.load(project)
  pick('a', 'b')
  regroup('group')
  const first = level().items.a?.groupId
  expect(first).toBeTruthy()
  expect(level().items.b?.groupId).toBe(first)
  pick('b', 'c')
  regroup('group')
  const merged = level().items.a?.groupId
  expect(merged).not.toBe(first)
  expect(merged).not.toBe('old')
  expect(Object.values(level().items).every((i) => i.groupId === merged)).toBe(true)
  pick('d')
  regroup('ungroup')
  expect(Object.values(level().items).some((i) => i.groupId)).toBe(false)
  expect(projectStore.getState().past).toHaveLength(3)
  projectStore.undo()
  expect(level().items.a?.groupId).toBe(merged)
  projectStore.undo()
  expect(level().items.b?.groupId).toBe(first)
  projectStore.undo()
  expect(level().items.a?.groupId).toBeUndefined()
})
it.each([
  ['left', 700, 600, 600, 2000],
  ['centreX', 1500, 1500, 600, 2000],
  ['right', 2300, 2400, 600, 2000],
  ['top', 700, 2400, 600, 700],
  ['centreY', 700, 2400, 1350, 1350],
  ['bottom', 700, 2400, 2100, 2000],
] as const)('aligns rotated footprints %s in one step', (dir, ax, bx, az, bz) => {
  start({ a: box(700, 600), b: box(2400, 2000, { rotationY: 90 }) })
  const before = level()
  align(dir)
  expect(level().items.a?.position).toMatchObject({ x: ax, z: az })
  expect(level().items.b?.position).toMatchObject({ x: bx, z: bz })
  projectStore.undo()
  expect(level()).toBe(before)
})
it('moves a whole group to a locked group and skips a wall picture', () => {
  const picture = box(0, 200, {
    attachedTo: { kind: 'wall', wallId: 'a-b', side: 'left', at: { x: 500, y: 500 } },
  })
  start({
    a: box(1000, 500, { groupId: 'g' }),
    b: box(1500, 500, { groupId: 'g' }),
    c: box(2100, 1500, { groupId: 'h' }),
    d: box(2600, 1500, { locked: true, groupId: 'h' }),
    picture,
  })
  pick('a', 'c', 'picture')
  align('right')
  expect(level().items.a?.position.x).toBe(2100)
  expect(level().items.b?.position.x).toBe(2600)
  expect(level().items.c?.position.x).toBe(2100)
  expect(level().items.d?.position.x).toBe(2600)
})
it('anchors a mixed kitchen by its floor members and ignores singleton ids', () => {
  start({
    a: box(800, 500, { groupId: 'single' }),
    b: box(2000, 1500, { groupId: 'k' }),
    c: box(100, 300, {
      groupId: 'k',
      attachedTo: { kind: 'wall', wallId: 'a-b', side: 'left', at: { x: 500, y: 500 } },
    }),
  })
  pick('a')
  expect(inspect(level(), editorStore.getState().selection).grouped).toEqual([])
  pick('a', 'b')
  align('left')
  expect(level().items.a?.position.x).toBe(2000)
  expect(level().items.b?.position.x).toBe(2000)
  pick('b')
  regroup('ungroup')
  expect(level().items.c?.groupId).toBeUndefined()
})
it('lets the vase follow once and protects a locked follower', () => {
  const vase = box(1050, 600, {
    size: { x: 50, y: 100, z: 50 },
    position: { x: 1050, y: 400, z: 600 },
    attachedTo: { kind: 'item', itemId: 'table', offset: { x: 50, y: 400, z: 0 }, rotation: 0 },
  })
  start({ table: box(1000, 600), vase, other: box(2300, 1500) })
  align('right')
  expect(level().items.vase?.position.x).toBe(2350)
  start({ table: box(1000, 600), vase: { ...vase, locked: true }, other: box(2300, 1500) })
  pick('table', 'other')
  align('right')
  expect(level().items.table?.position.x).toBe(1000)
  expect(level().items.other?.position.x).toBe(1000)
})
it('rejects the entire edit at a rotated column or wall', () => {
  start(
    { a: box(700, 500), b: box(2000, 1500), c: box(3000, 2200) },
    {
      post: {
        position: { x: 700, y: 1500 },
        size: { x: 100, y: 900, z: 100 },
        rotation: 37,
        finish: defaultWallFinish(),
      },
    },
  )
  const before = level()
  align('left')
  expect(level()).toBe(before)
  expect(editorStore.getState().notice).toBe('group-align:blocked')
  start({ a: box(170, 500, { rotationY: 90, locked: true }), b: box(1500, 1500) })
  align('centreX')
  expect(projectStore.getState().past).toHaveLength(0)
  expect(editorStore.getState().notice).toBe('group-align:blocked')
})
it('warns about overlap without snapping or refusing', () => {
  start({ a: box(705, 500), b: box(2000, 520) })
  align('left')
  expect(level().items.b?.position.x).toBe(705)
  expect(editorStore.getState().notice).toBe('group-align:overlap')
})
it('does not warn about overlaps inside a group', () => {
  start({
    a: box(1500, 500, { groupId: 'g' }),
    b: box(1600, 500, { groupId: 'g' }),
    c: box(800, 1500),
  })
  align('left')
  expect(level().items.a?.position.x).toBe(800)
  expect(editorStore.getState().notice).toBeNull()
})

it.each(Object.entries(samples))('accepts items flush with any wall in %s', (_, make) => {
  projectStore.load(make())
  const { defaults } = projectStore.getState().project
  const blocked = obstructionTest(level(), defaults)
  const nodes = Object.values(level().nodes)
  const size = { x: 400, y: 400, z: 200 }
  let placed = 0
  for (const from of nodes) {
    for (const to of nodes) {
      const point = { x: (from.x + to.x) / 2, y: 0, z: (from.y + to.y) / 2 }
      const spot = service('placement').place({
        level: level(),
        defaults,
        size,
        rotationY: 0,
        mount: 'floor',
        point,
      })
      if (!spot.valid) continue
      placed++
      const item = box(0, 0, { size, position: spot.position, rotationY: spot.rotationY })
      expect(blocked(item)).toBe(false)
    }
  }
  expect(placed).toBeGreaterThan(0)
})

it('uses the combined bounds of multiple locked items at arbitrary angles', () => {
  start({
    a: box(800, 500, { locked: true, rotationY: 45 }),
    b: box(2400, 600, { locked: true }),
    c: box(3000, 1600),
  })
  align('centreX')
  expect(level().items.c?.position.x).toBeCloseTo((800 - 300 / Math.sqrt(2) + 2600) / 2)
  expect(level().items.a?.position.x).toBe(800)
  expect(level().items.b?.position.x).toBe(2400)
})

it('ignores edits while dragging', () => {
  start({ a: box(700, 500), b: box(2000, 1500) })
  const gesture = projectStore.beginGesture('drag')
  try {
    regroup('group')
    align('left')
    expect(level().items.a?.groupId).toBeUndefined()
    expect(level().items.b?.position.x).toBe(2000)
    expect(projectStore.getState().busy).toBe(true)
  } finally {
    gesture.cancel()
  }
})
