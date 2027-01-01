import { beforeAll, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { activeLevel, createProjectStore, service } from '@/core'
import { addTestTypes, box, flat, ofType, size } from './flats.test.helper'

beforeAll(() => {
  loadModules()
  addTestTypes()
})

// `rectangle`: inner faces at x 60..3940 and z 60..2940.
describe('floor items', () => {
  it('follow the pointer and keep their rotation away from walls', () => {
    const { put } = flat('rectangle')
    for (const rotationY of [0, 30, 200, -45]) {
      const result = put({
        point: { x: 2013, y: 0, z: 1507 },
        rotationY,
        size: size(500, 500, 500),
      })
      expect(result).toMatchObject({ position: { x: 2013, y: 0, z: 1507 }, rotationY, valid: true })
      expect(result.attachedTo).toBeUndefined()
    }
  })

  it.each([
    ['left', { x: 500, y: 0, z: 1500 }, { x: 360, y: 0, z: 1500 }, 90],
    ['right', { x: 3600, y: 0, z: 1500 }, { x: 3640, y: 0, z: 1500 }, -90],
    ['top', { x: 2000, y: 0, z: 200 }, { x: 2000, y: 0, z: 360 }, 0],
    ['bottom', { x: 2000, y: 0, z: 2700 }, { x: 2000, y: 0, z: 2640 }, 180],
  ])('stand with their back against the %s wall, facing the room', (_, point, position, turn) => {
    const { put } = flat('rectangle')
    expect(put({ point })).toMatchObject({ position, rotationY: turn, valid: true })
  })

  it('do not snap from far away', () => {
    const { put } = flat('rectangle')
    expect(put({ point: { x: 2000, y: 0, z: 570 } }).position.z).toBe(570)
    expect(put({ point: { x: 2000, y: 0, z: 550 } }).position.z).toBe(360)
  })

  it('still mean the inside when dragged a bit through an outer wall', () => {
    const { put } = flat('rectangle')
    expect(put({ point: { x: 2000, y: 0, z: -200 } }).position).toEqual({ x: 2000, y: 0, z: 360 })
  })

  it('go into corners', () => {
    const { put } = flat('rectangle')
    for (const point of [
      { x: 450, y: 0, z: 250 },
      { x: 700, y: 0, z: 250 },
      { x: -20, y: 0, z: -30 },
    ]) {
      expect(put({ point }).position).toEqual({ x: 560, y: 0, z: 360 })
    }
  })

  it('stand flat against slanted walls', () => {
    // Wall a-w of `awkward` goes from (0, 0) to (-450, 3500) and is 400 thick.
    const { put } = flat('awkward')
    const { position, rotationY, valid } = put({ point: { x: 200, y: 0, z: 1500 } })
    const length = Math.hypot(450, 3500)
    const normal = { x: 3500 / length, y: 450 / length }
    expect(valid).toBe(true)
    expect(rotationY).toBeCloseTo((Math.atan2(3500, 450) * 180) / Math.PI, 2)
    expect(position.x * normal.x + position.z * normal.y).toBeCloseTo(200 + 300, 1)
  })

  it('line up with the edges of neighbours and touch them', () => {
    const sideboard = box({ x: 1000, y: 0, z: 260 }, size(800, 800, 400))
    const { put } = flat('rectangle', { sideboard })
    // Its right edge is at 1400, so the next one of 600 wide has its centre at 1700.
    const next = put({ point: { x: 1745, y: 0, z: 250 }, size: size(600, 500, 400) })
    expect(next.position).toEqual({ x: 1700, y: 0, z: 260 })
    expect(next.overlaps).toEqual([])
    // In the open, left edges in line: 600 + 300.
    const line = put({ point: { x: 920, y: 0, z: 1100 }, size: size(600, 500, 400) })
    expect(line.position.x).toBe(900)
  })

  it('are not put in a wall or a column', () => {
    const { put } = flat('awkward')
    const pillar = put({ point: { x: 3400, y: 0, z: 1500 }, size: size(600, 500, 600) })
    expect(pillar.valid).toBe(true)
    expect(Math.hypot(pillar.position.x - 3500, pillar.position.z - 1500)).toBeGreaterThan(440)
  })

  it('turn no backs towards the middle of a wide doorway', () => {
    const { put } = flat('awkward')
    // `full` in m-o is an opening up to the ceiling.
    const point = { x: 6500, y: 0, z: 3600 }
    const result = put({ point, size: size(300, 500, 300), rotationY: 45 })
    expect(result).toMatchObject({ position: point, rotationY: 45, valid: true })
  })

  it('are not valid when they are higher than the room or fit nowhere', () => {
    const { put } = flat('rectangle')
    expect(put({ point: { x: 2000, y: 0, z: 1500 }, size: size(600, 2700, 600) }).valid).toBe(false)
    expect(put({ point: { x: 2000, y: 0, z: 1500 }, size: size(5000, 500, 900) }).valid).toBe(false)
  })

  it('work in a flat without walls', () => {
    const { put, level } = flat('rectangle', {})
    Object.assign(level, { nodes: {}, walls: {}, rooms: {} })
    const point = { x: 10, y: 0, z: 20 }
    expect(put({ point })).toMatchObject({ position: point, valid: true, clearances: [] })
    expect(put({ point, mount: 'wall' }).valid).toBe(false)
    expect(put({ point, mount: 'ceiling' }).valid).toBe(false)
  })
})

describe('wall items', () => {
  const picture = { mount: 'wall', size: size(700, 500, 30) } as const

  it('hang on the side of the wall the pointer is nearest to', () => {
    const { put } = flat('two-rooms')
    // f-g, 120 thick, goes down at x 3500: its left side is the bedroom.
    expect(put({ ...picture, point: { x: 3530, y: 0, z: 1500 } })).toMatchObject({
      position: { x: 3575, y: 1250, z: 1500 },
      rotationY: 90,
      attachedTo: { kind: 'wall', wallId: 'f-g', side: 'left', at: { x: 1500, y: 1250 } },
      valid: true,
    })
    expect(put({ ...picture, point: { x: 3470, y: 0, z: 1400 } })).toMatchObject({
      position: { x: 3425, y: 1250, z: 1400 },
      rotationY: -90,
      attachedTo: { wallId: 'f-g', side: 'right', at: { x: 1400, y: 1250 } },
    })
  })

  it('agree with the picture in the sample', () => {
    const { put, level } = flat('furnished')
    const { position, rotationY, attachedTo } = level.items.picture!
    const result = put({
      ...picture,
      itemId: 'picture',
      point: { ...position, y: 0 },
      rotationY,
    })
    expect(result).toMatchObject({ position, rotationY, attachedTo, valid: true })
  })

  it('choose the room side inside an outer wall, and the outside in front of it', () => {
    const { put } = flat('two-rooms')
    const inside = put({ ...picture, point: { x: -100, y: 0, z: 2000 } })
    expect(inside.attachedTo).toMatchObject({ wallId: 'a-b', side: 'left' })
    const outside = put({ ...picture, point: { x: -160, y: 1500, z: 2000 } })
    expect(outside.attachedTo).toMatchObject({ wallId: 'a-b', side: 'right' })
  })

  it('have their middle at the pointer in 3D, within the wall', () => {
    const { put } = flat('rectangle')
    const at = (x: number, y: number) =>
      put({ ...picture, point: { x, y, z: 60 }, over: { kind: 'wall', id: 'd-a' } }).position
    expect(at(2000, 1000)).toEqual({ x: 2000, y: 750, z: 75 })
    expect(at(3900, 2590)).toEqual({ x: 3590, y: 2100, z: 75 })
    expect(at(100, 10)).toEqual({ x: 410, y: 0, z: 75 })
  })

  it('keep their height when dragged on the plan', () => {
    const { level, put } = flat('furnished')
    level.items.picture!.position.y = 300
    const result = put({ ...picture, itemId: 'picture', point: { x: 160, y: 0, z: 2500 } })
    expect(result.position).toEqual({ x: 165, y: 300, z: 2500 })
  })

  it('stay below the ceiling of a lower room', () => {
    const { put } = flat('two-rooms')
    const result = put({ ...picture, point: { x: 3565, y: 2590, z: 1500 } })
    expect(result.position.y).toBe(1950)
  })

  it('avoid openings, and hang in front of one only when there is no other place', () => {
    const { put, level, project } = flat('two-rooms')
    // `south` is 2400 wide: 1500..3900 along b-c.
    const aside = put({ ...picture, point: { x: 1700, y: 0, z: 5900 } })
    expect(aside.position.x).toBe(1150)
    expect(aside.valid).toBe(true)
    const above = put({
      mount: 'wall',
      size: size(700, 200, 30),
      point: { x: 2700, y: 2200, z: 5840 },
    })
    expect(above.position).toMatchObject({ x: 2700, y: 2300 })

    level.openings.south = { ...level.openings.south!, offset: 200, width: 6600 }
    const curtain = service('placement').place({
      level: { ...level, openings: { ...level.openings } },
      defaults: project.defaults,
      mount: 'wall',
      size: size(6650, 2400, 50),
      rotationY: 0,
      point: { x: 3500, y: 0, z: 5840 },
    })
    expect(curtain.valid).toBe(true)
  })

  it('are not valid away from walls or when they do not fit', () => {
    const { put } = flat('rectangle')
    const away = put({ ...picture, point: { x: 2000, y: 0, z: 1500 } })
    expect(away).toMatchObject({ position: { x: 2000, z: 1500 }, valid: false })
    expect(away.attachedTo).toBeUndefined()
    const point = { x: 2000, y: 0, z: 100 }
    expect(put({ ...picture, size: size(3900, 500, 30), point }).valid).toBe(false)
    expect(put({ ...picture, size: size(500, 2700, 30), point }).valid).toBe(false)
  })

  it('cross the seam where a wall behind theirs joins', () => {
    // In `awkward`, the half-height wall t-u joins w-t and t-m from the other side.
    const { put } = flat('awkward')
    const result = put({ ...picture, point: { x: 1400, y: 1500, z: 3570 } })
    expect(result).toMatchObject({
      position: { x: 1400, y: 1250, z: 3575 },
      attachedTo: { wallId: 'w-t', side: 'right' },
      valid: true,
    })
    const aside = put({ ...picture, point: { x: 1400, y: 500, z: 3430 } })
    expect(aside.position).toMatchObject({ x: 1090, z: 3425 })
  })
})

describe('ceiling items', () => {
  const lamp = { mount: 'ceiling', size: size(400, 300, 400) } as const

  it('hang from the ceiling of their room', () => {
    const { put } = flat('two-rooms')
    expect(put({ ...lamp, point: { x: 5000, y: 0, z: 1500 } })).toMatchObject({
      position: { x: 5000, y: 2150, z: 1500 },
      attachedTo: { kind: 'ceiling', roomId: 'bedroom' },
      valid: true,
    })
    expect(put({ ...lamp, point: { x: 2000, y: 0, z: 1500 } }).position.y).toBe(2300)
  })

  it('stay out of walls and need a room', () => {
    const { put } = flat('two-rooms')
    expect(put({ ...lamp, point: { x: 100, y: 0, z: 2000 } })).toMatchObject({
      position: { x: 350, z: 2000 },
      valid: true,
    })
    expect(put({ ...lamp, point: { x: 12000, y: 0, z: 2000 } })).toMatchObject({ valid: false })
  })
})

describe('surface items', () => {
  const vase = { mount: 'surface', size: size(150, 300, 150) } as const

  it('stand on the highest thing that is big enough, otherwise on the floor', () => {
    const { put, level } = flat('furnished')
    level.items.tray = box({ x: 2000, y: 750, z: 3500 }, size(400, 20, 300), {
      attachedTo: {
        kind: 'item',
        itemId: 'table',
        offset: { x: 0, y: 750, z: 0 },
        rotation: 0,
      },
    })
    const on = (x: number, z: number) => put({ ...vase, point: { x, y: 0, z } })
    expect(on(2000, 3500)).toMatchObject({
      position: { x: 2000, y: 770, z: 3500 },
      attachedTo: { kind: 'item', itemId: 'tray', offset: { x: 0, y: 20, z: 0 }, rotation: 0 },
      overlaps: [],
      valid: true,
    })
    expect(on(1500, 3700).attachedTo).toMatchObject({ itemId: 'table' })
    expect(on(2000, 4500)).toMatchObject({ position: { y: 0 } })
    expect(on(2000, 4500).attachedTo).toBeUndefined()
  })

  it('stay on the surface near its edge, also when it is turned', () => {
    const { put } = flat('furnished')
    // `tilted` is 800 x 800, turned by 30 degrees, at (5200, 4200).
    const edge = { x: 5200 + 390 * Math.cos(Math.PI / 6), z: 4200 - 390 * Math.sin(Math.PI / 6) }
    const result = put({ ...vase, rotationY: 30, point: { ...edge, y: 0 } })
    expect(result.attachedTo).toMatchObject({ itemId: 'tilted', offset: { x: 325, y: 900, z: 0 } })
    expect(result.rotationY).toBe(30)
  })

  it('go to what the pointer is over in 3D, not to a shelf above it', () => {
    const shelf = box({ x: 2000, y: 1500, z: 3500 }, size(1000, 30, 400))
    const { put, level } = flat('furnished')
    level.items.shelf = shelf
    const point = { x: 2000, y: 750, z: 3500 }
    expect(put({ ...vase, point }).attachedTo).toMatchObject({ itemId: 'shelf' })
    expect(put({ ...vase, point, over: { kind: 'item', id: 'table' } })).toMatchObject({
      attachedTo: { itemId: 'table' },
    })
    expect(put({ ...vase, point, over: { kind: 'room', id: 'living' } }).position.y).toBe(0)
  })

  it('never stand on themselves, on what they carry, on rugs, lamps or too close to a ceiling', () => {
    const { put, level } = flat('furnished')
    const table = level.items.table!
    const point = { x: 2300, y: 0, z: 3400 }
    const own = put({ mount: 'surface', itemId: 'table', size: table.size, point })
    expect(own.attachedTo).toBeUndefined()
    level.items.rug = box({ x: 1000, y: 0, z: 1500 }, size(1000, 40, 1000), ofType('test.rug'))
    expect(put({ ...vase, point: { x: 1000, y: 0, z: 1500 } }).position.y).toBe(0)
    level.items.wardrobe = box({ x: 1000, y: 0, z: 1500 }, size(1000, 2400, 1000))
    expect(put({ ...vase, point: { x: 1000, y: 0, z: 1500 } }).attachedTo).toBeUndefined()
  })
})

describe('overlaps', () => {
  const of = (sample: ReturnType<typeof flat>, id: string) =>
    service('placement').overlaps(sample.level, sample.project.defaults, id)

  it('use real heights and turned outlines', () => {
    const sample = flat('furnished')
    const found = Object.keys(sample.level.items).map((id) => [id, of(sample, id)])
    expect(Object.fromEntries(found)).toEqual({
      table: [],
      vase: [],
      sofa: [],
      tilted: [],
      picture: [],
      lamp: [],
      bed: ['bedside'],
      bedside: ['bed'],
    })
    // Its bounding box overlaps the sofa, the turned box itself doesn't.
    sample.level.items.sofa!.position = { x: 3780, y: 0, z: 4950 }
    expect(of(sample, 'sofa')).toEqual([])
    sample.level.items.sofa!.position = { x: 3900, y: 0, z: 4950 }
    expect(of(sample, 'sofa')).toEqual(['tilted'])
  })

  it('ignore rugs and things that only touch', () => {
    const sample = flat('rectangle', {
      a: box({ x: 1000, y: 0, z: 1000 }, size(600, 800, 600)),
      b: box({ x: 1600, y: 0, z: 1000 }, size(600, 800, 600)),
      rug: box({ x: 1300, y: 0, z: 1000 }, size(2000, 50, 1400), ofType('test.rug')),
      mat: box({ x: 1300, y: 0, z: 1000 }, size(900, 10, 600), {
        source: { kind: 'model', assetId: 'mat' },
      }),
    })
    for (const id of ['a', 'b', 'rug', 'mat']) expect(of(sample, id)).toEqual([])
    expect(of(sample, 'missing')).toEqual([])
  })

  it('are reported by place for the new position, without what moves along', () => {
    const { put, level } = flat('furnished')
    const move = { itemId: 'table', size: level.items.table!.size }
    expect(put({ ...move, point: { x: 2100, y: 0, z: 3500 } }).overlaps).toEqual([])
    expect(put({ ...move, point: { x: 5100, y: 0, z: 4000 } }).overlaps).toEqual(['tilted'])
  })
})

describe('clearances', () => {
  it('measure to walls and furniture: front, right, back, left', () => {
    const { put } = flat('rectangle', {
      other: box({ x: 3000, y: 0, z: 1600 }, size(400, 500, 400)),
    })
    const { clearances } = put({ point: { x: 1500, y: 0, z: 1500 } })
    expect(clearances.map(({ distance }) => distance)).toEqual([1140, 800, 1140, 940])
    for (const { from, to, distance } of clearances) {
      expect(Math.hypot(from.x - to.x, from.y - to.y)).toBeCloseTo(distance, 2)
    }
    expect(clearances[1]).toMatchObject({ from: { x: 2000 }, to: { x: 2800 } })
  })

  it('follow the rotation and skip what is above or below', () => {
    const { put } = flat('rectangle', {
      high: box({ x: 3000, y: 1500, z: 1500 }, size(400, 300, 400)),
    })
    const { clearances } = put({ point: { x: 1500, y: 0, z: 1500 }, rotationY: 90 })
    expect(clearances.map(({ distance }) => distance)).toEqual([2140, 940, 1140, 940])
  })
})

it('reads drafts inside an edit', () => {
  const { project } = flat('furnished')
  const store = createProjectStore(project)
  let inside: unknown
  const ask = (level: ReturnType<typeof activeLevel>, defaults = project.defaults) =>
    service('placement').place({
      level,
      defaults,
      itemId: 'vase',
      size: level.items.vase!.size,
      mount: 'surface',
      rotationY: 0,
      point: { x: 1700, y: 0, z: 3500 },
    })
  store.edit('test', (level, draft) => {
    level.items.table!.position.x = 1900
    inside = ask(level, draft.defaults)
  })
  expect(inside).toEqual(ask(activeLevel(store.getState().project)))
  expect(inside).toMatchObject({ attachedTo: { itemId: 'table' } })
})
