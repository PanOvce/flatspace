import { samples } from '@fixtures'
import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { type Item, type KitchenRequest, projectSchema, toRadians } from '@/contracts'
import { activeLevel } from '@/core'
import { layout } from './layout'

beforeAll(loadModules)

const top = { wallId: 'd-a', side: 'left', start: 0, end: 4000 } as const
const right = { wallId: 'c-d', side: 'left', start: 0, end: 3000 } as const
function request(): KitchenRequest {
  const project = samples.rectangle()
  return {
    level: activeLevel(project),
    defaults: project.defaults,
    runs: [top],
    appliances: [],
    wallUnits: true,
  }
}
function kind(item: Item) {
  return item.source.kind === 'catalogue' ? item.source.typeId.slice(8) : ''
}

it('fits all appliances in 1800 mm and leaves the hob and fridge clear', () => {
  const r = request()
  r.runs = [{ ...top, start: 100, end: 1900 }]
  r.appliances = ['sink', 'hob', 'oven', 'fridge']
  const { items, problems } = layout(r)
  expect(problems).toEqual([])
  expect(items.map(kind)).toEqual([
    'plinth',
    'fridge',
    'plinth',
    'base',
    'sink',
    'wall',
    'plinth',
    'oven',
    'hob',
  ])
  expect(items.find((i) => kind(i) === 'wall')?.attachedTo).toEqual({
    kind: 'wall',
    wallId: 'd-a',
    side: 'left',
    at: { x: 1000, y: 1440 },
  })
  expect(items.at(-1)?.position).toEqual({ x: 1600, y: 860, z: 360 })
  expect(new Set(items.map((i) => i.groupId)).size).toBe(1)
  expect(items[0]?.groupId).toBeTruthy()
  expect(layout(r).items[0]?.groupId).not.toBe(items[0]?.groupId)
  expect(layout({ ...r, runs: [{ ...top, start: 100, end: 1899 }] }).items).toEqual([])
})

it.each([0, 37, -126, 180])('fills an L once at %i degrees in either order', (angle) => {
  const r = request()
  r.runs = [right, top]
  const a = toRadians(angle),
    c = Math.cos(a),
    s = Math.sin(a)
  for (const p of Object.values(r.level.nodes)) {
    const { x, y } = p
    p.x = x * c + y * s + 100
    p.y = y * c - x * s - 20
  }
  const result = layout(r)
  expect(result.problems).toEqual([])
  const tops = result.items.filter((i) => kind(i) === 'worktop')
  expect(tops.reduce((sum, i) => sum + i.size.x, 0)).toBeCloseTo(3880 + 2880 - 600)
  const rects = tops.map((i) => {
    const x = (i.position.x - 100) * c - (i.position.z + 20) * s
    const y = (i.position.z + 20) * c + (i.position.x - 100) * s
    const horizontal = Math.abs(Math.cos(toRadians(i.rotationY - angle))) > 0.5
    const w = horizontal ? i.size.x : 600,
      h = horizontal ? 600 : i.size.x
    expect(x - w / 2).toBeGreaterThan(59.999)
    expect(x + w / 2).toBeLessThan(3940.001)
    expect(y - h / 2).toBeGreaterThan(59.999)
    expect(y + h / 2).toBeLessThan(2940.001)
    return { x, y, w, h }
  })
  for (const a of rects)
    for (const b of rects)
      if (a !== b)
        expect(
          Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 0.001 ||
            Math.abs(a.y - b.y) >= (a.h + b.h) / 2 - 0.001,
        ).toBe(true)
  expect(layout({ ...r, runs: [top, right] }).items.map((i) => i.position)).toEqual(
    result.items.map((i) => i.position),
  )
})

it('rejects invalid spans, incompatible corners and duplicates atomically', () => {
  const r = request()
  for (const runs of [
    [],
    [top, right, top],
    [top, top],
    [top, { ...right, start: 500 }],
    [top, { ...right, side: 'right' as const }],
    ...[
      { end: 4001 },
      { end: NaN },
      { start: -1 },
      { end: 0 },
      { end: 359 },
      { wallId: 'missing' },
    ].map((change) => [{ ...top, ...change }]),
  ]) {
    expect(layout({ ...r, runs })).toMatchObject({ items: [], problems: [expect.any(String)] })
  }
  expect(layout({ ...r, appliances: ['sink', 'sink'] }).items).toEqual([])
  r.level.nodes.c = { x: 3900, y: 2900 }
  expect(layout({ ...r, runs: [top, { ...right, end: 2800 }] }).items).toEqual([])
})

it('respects sill and ceiling heights and checks the return behind the corner', () => {
  const r = request()
  r.level.openings.test = {
    kind: 'window',
    wallId: right.wallId,
    offset: 2500,
    width: 300,
    height: 1000,
    sill: 900,
    parts: {},
  }
  r.runs = [top, right]
  expect(layout(r).problems).toContain('kitchen:opening')
  r.wallUnits = false
  expect(layout(r).problems).toEqual([])
  r.level.openings.test.sill = 899
  expect(layout(r).items).toEqual([])
  r.level.openings = {}
  for (const room of Object.values(r.level.rooms)) room.ceilingHeight = 2000
  expect(layout({ ...r, appliances: ['fridge'] }).problems).toContain('kitchen:height')
})

it.each(Object.entries(samples))('generates serializable items without editing %s', (_, make) => {
  const project = make(),
    level = activeLevel(project)
  const before = structuredClone(project)
  for (const [wallId, wall] of Object.entries(level.walls)) {
    const a = level.nodes[wall.from],
      b = level.nodes[wall.to]
    if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) < 900) continue
    const result = layout({
      level,
      defaults: project.defaults,
      runs: [{ wallId, side: 'right', start: 200, end: 800 }],
      wallUnits: false,
      appliances: ['oven'],
    })
    if (result.problems.length) continue
    expect(project).toEqual(before)
    expect(result.items.map(kind)).toEqual(['plinth', 'oven', 'worktop'])
    for (const [i, item] of result.items.entries()) level.items[`test${i}`] = item
    expect(projectSchema.safeParse(project).success).toBe(true)
    return
  }
  throw new Error('No usable sample wall')
})

it('uses a filler for a narrow remainder and mirrors the opposite face', () => {
  const r = request()
  r.runs = [{ ...top, side: 'right', start: 100, end: 760 }]
  r.appliances = ['sink']
  const { items } = layout(r)
  expect(items.map(kind)).toEqual(['plinth', 'base', 'sink', 'wall', 'plinth', 'filler', 'worktop'])
  expect(items[2]?.position).toEqual({ x: 3600, y: 860, z: -360 })
  expect(items[5]?.size.x).toBe(60)
})

it('gives drawers to every second free cabinet, and never to the one with the sink', () => {
  const r = request()
  r.appliances = ['sink']
  const { items } = layout(r)
  const drawers = items.flatMap(({ source }) =>
    source.kind === 'catalogue' && source.typeId === 'kitchen.base'
      ? [source.params?.drawers ?? 0]
      : [],
  )
  expect(drawers.length).toBeGreaterThan(3)
  expect(drawers[0]).toBe(0)
  drawers.slice(1).forEach((count, i) => {
    expect(count).toBe(i % 2 ? 0 : 3)
  })
})
