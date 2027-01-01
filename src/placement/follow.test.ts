import { beforeAll, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Attachment, Item } from '@/contracts'
import { brokenReferences, defaultWallFinish } from '@/core'
import { addTestTypes, box, editable, ofType, size } from './flats.test.helper'

beforeAll(() => {
  loadModules()
  addTestTypes()
})

const on = (itemId: string, x: number, y: number, z: number, rotation = 0): Partial<Item> => ({
  attachedTo: { kind: 'item', itemId, offset: { x, y, z }, rotation },
})
const wallLink = (item: Item) => item.attachedTo as Extract<Attachment, { kind: 'wall' }>

describe('the sample `furnished`', () => {
  it('stays as it is when something else changes', () => {
    const { edit, level } = editable('furnished')
    const before = structuredClone(level().items)
    edit((level, project) => {
      level.rooms.living!.name = 'Salon'
      project.northAngle = 20
    })
    edit((level) => void (level.items.bed!.parts = {}))
    edit((level) => void (level.nodes.e = { x: 7000.5, y: 0 }))
    expect(level().items).toEqual({ ...before, bed: { ...before.bed, parts: {} } })
  })

  it('stays as it is when every attachment is worked out again', () => {
    const { edit, level } = editable('furnished')
    const before = structuredClone(level().items)
    const walls = structuredClone(level().walls)
    // New objects with the same content, and new walls with the same places.
    edit((level) => {
      for (const [id, item] of Object.entries(before)) level.items[id] = structuredClone(item)
      level.walls = walls
      level.nodes = { ...level.nodes }
    })
    expect(level().items).toEqual(before)
  })
})

describe('items on a wall', () => {
  it('follow a wall that moves sideways, in one undo step', () => {
    const { edit, item, store } = editable('furnished')
    edit((level) => {
      level.nodes.a!.x -= 400
      level.nodes.b!.x -= 400
    })
    expect(item('picture').position).toEqual({ x: -235, y: 1400, z: 2000 })
    expect(store.getState().past).toHaveLength(1)
    store.undo()
    expect(item('picture').position.x).toBe(165)
  })

  it('stay in place when the wall gets longer or shorter at either end', () => {
    for (const node of ['a', 'b'] as const) {
      const { edit, item } = editable('furnished')
      edit((level) => void (level.nodes[node]!.y += node === 'a' ? -700 : 700))
      expect(item('picture').position).toEqual({ x: 165, y: 1400, z: 2000 })
    }
  })

  it('turn with the wall', () => {
    const { edit, item } = editable('furnished')
    edit((level) => void (level.nodes.a = { x: 1000, y: 0 }))
    const { position, rotationY } = item('picture')
    const length = Math.hypot(1000, 6000)
    expect(rotationY).toBeCloseTo((Math.atan2(6000, 1000) * 180) / Math.PI, 2)
    // 4000 along from b, and 165 from the centre line.
    expect(position.x).toBeCloseTo((4000 * 1000) / length + (165 * 6000) / length, 1)
    expect(position.z).toBeCloseTo(6000 - (4000 * 6000) / length + (165 * 1000) / length, 1)
  })

  it('follow thickness, height and a wall that became too short', () => {
    const { edit, item } = editable('furnished')
    edit((level) => void (level.walls['a-b']!.thickness = 500))
    expect(item('picture').position.x).toBe(265)
    edit((level) => void (level.rooms.living!.ceilingHeight = 1800))
    expect(item('picture').position.y).toBe(1300)
    edit((level) => {
      for (const id of ['a', 'f', 'e'] as const) level.nodes[id]!.y = 1900
    })
    // The inner face now starts at 1900 + 150, and the picture is 700 wide.
    expect(item('picture').position.z).toBeCloseTo(2400, 0)
  })

  it('keep their back to the wall when they get deeper', () => {
    const { edit, item } = editable('furnished')
    edit((level) => void (level.items.picture!.size.z = 200))
    expect(item('picture').position).toEqual({ x: 250, y: 1400, z: 2000 })
  })

  it('stay in place when another wall splits theirs', () => {
    for (const z of [1000, 3200]) {
      const { edit, item, level } = editable('furnished')
      edit((level) => {
        level.nodes.s = { x: 0, y: z }
        level.nodes.t = { x: 1000, y: z }
        const finish = defaultWallFinish()
        level.walls.extra = { from: 's', to: 't', thickness: 100, left: finish, right: finish }
      })
      expect(Object.keys(level().walls)).toHaveLength(10)
      expect(item('picture').position).toEqual({ x: 165, y: 1400, z: 2000 })
      const { wallId, side, at } = wallLink(item('picture'))
      const wall = level().walls[wallId]!
      const start = level().nodes[side === 'left' ? wall.to : wall.from]!
      expect(Math.abs(start.y - 2000)).toBeCloseTo(at.x, 3)
    }
  })

  it('make way for a wall that is drawn through them', () => {
    const { edit, item } = editable('furnished')
    edit((level) => {
      level.nodes.s = { x: 0, y: 1900 }
      level.nodes.t = { x: 1000, y: 1900 }
      const finish = defaultWallFinish()
      level.walls.extra = { from: 's', to: 't', thickness: 100, left: finish, right: finish }
    })
    expect(item('picture').position).toEqual({ x: 165, y: 1400, z: 2300 })
  })

  it('update their attachment when they are moved', () => {
    const { edit, item } = editable('furnished')
    edit((level) => void (level.items.picture!.position = { x: 165, y: 1000, z: 3000 }))
    expect(item('picture').position).toEqual({ x: 165, y: 1000, z: 3000 })
    expect(wallLink(item('picture')).at).toEqual({ x: 3000, y: 1000 })
    edit((level) => void (level.items.picture!.position.x = 1500))
    expect(item('picture').position.x).toBe(1500)
    expect(item('picture').attachedTo).toBeUndefined()
  })

  it('fall to the next surface when the wall is deleted', () => {
    const { edit, item, level } = editable('furnished')
    edit((level) => void delete level.walls['a-b'])
    expect(item('picture')).toMatchObject({ position: { x: 165, y: 0, z: 2000 } })
    expect(item('picture').attachedTo).toBeUndefined()
    // The room is open now, but the lamp stays where it was.
    expect(level().rooms.living).toBeUndefined()
    expect(item('lamp').position.y).toBe(2300)
  })
})

describe('items on a ceiling', () => {
  it('follow its height, and hang by their top when they are resized', () => {
    const { edit, item } = editable('furnished')
    edit((level) => void (level.rooms.living!.ceilingHeight = 3000))
    expect(item('lamp').position).toEqual({ x: 2000, y: 2700, z: 3500 })
    edit((level) => void (level.items.lamp!.size.y = 500))
    expect(item('lamp').position.y).toBe(2500)
  })

  it('belong to the room they are moved to', () => {
    const { edit, item } = editable('furnished')
    edit((level) => void Object.assign(level.items.lamp!.position, { x: 5000, z: 1500 }))
    expect(item('lamp')).toMatchObject({
      position: { x: 5000, y: 2150, z: 1500 },
      attachedTo: { roomId: 'bedroom' },
    })
    edit((level) => void (level.items.lamp!.position.y = 1700))
    expect(item('lamp').position.y).toBe(1700)
    expect(item('lamp').attachedTo).toBeUndefined()
  })

  it('are attached again when their room is closed again', () => {
    const { edit, item, level } = editable('furnished')
    edit((level) => void (level.items.lamp!.source = ofType('test.lamp').source!))
    const wall = level().walls['a-b']!
    edit((level) => void delete level.walls['a-b'])
    expect(item('lamp').attachedTo).toBeUndefined()
    edit((level) => {
      level.nodes.a = { x: 0, y: 0 }
      level.nodes.b = { x: 0, y: 6000 }
      level.walls.again = { ...structuredClone(wall) }
    })
    expect(item('lamp').attachedTo).toMatchObject({ kind: 'ceiling' })
  })
})

describe('items on items', () => {
  const chain = () =>
    editable('rectangle', {
      table: box({ x: 2000, y: 0, z: 1500 }, size(1600, 750, 900)),
      tray: box({ x: 2300, y: 750, z: 1500 }, size(400, 20, 300), on('table', 300, 750, 0)),
      vase: box({ x: 2400, y: 770, z: 1550 }, size(100, 300, 100), on('tray', 100, 20, 50)),
    })

  it('follow moving and turning in a chain', () => {
    const { edit, item } = chain()
    edit((level) => {
      level.items.table!.position = { x: 1000, y: 0, z: 1000 }
      level.items.table!.rotationY = 90
    })
    // Turned counter-clockwise on the plan, +x points up.
    expect(item('tray')).toMatchObject({ position: { x: 1000, y: 750, z: 700 }, rotationY: 90 })
    expect(item('vase')).toMatchObject({ position: { x: 1050, y: 770, z: 600 }, rotationY: 90 })
  })

  it('follow resizing', () => {
    const { edit, item } = chain()
    edit((level) => void (level.items.table!.size = size(800, 900, 900)))
    expect(item('tray').position).toEqual({ x: 2150, y: 900, z: 1500 })
    expect(item('vase').position).toEqual({ x: 2250, y: 920, z: 1550 })
    // Too small now for the middle of the tray to stay, so it moves in from the edge.
    edit((level) => void (level.items.table!.size = size(420, 900, 900)))
    expect(item('tray').position.x).toBeCloseTo(2010, 3)
  })

  it('may be moved together with what they stand on', () => {
    const { edit, item } = chain()
    edit((level) => {
      for (const one of Object.values(level.items)) one.position.x -= 300
    })
    expect(item('vase')).toMatchObject({
      position: { x: 2100, y: 770, z: 1550 },
      attachedTo: { itemId: 'tray', offset: { x: 100, y: 20, z: 50 } },
    })
  })

  it('keep their own move and take along what they carry', () => {
    const { edit, item } = chain()
    edit((level) => void (level.items.tray!.position.x = 1700))
    expect(item('tray')).toMatchObject({
      position: { x: 1700, y: 750, z: 1500 },
      attachedTo: { itemId: 'table', offset: { x: -300, y: 750, z: 0 } },
    })
    expect(item('vase').position).toEqual({ x: 1800, y: 770, z: 1550 })
    edit((level) => void (level.items.vase!.position.y = 900))
    expect(item('vase')).toMatchObject({ position: { y: 900 }, attachedTo: { itemId: 'tray' } })
    edit((level) => void (level.items.vase!.position.z = 2500))
    expect(item('vase').position).toEqual({ x: 1800, y: 0, z: 2500 })
    expect(item('vase').attachedTo).toBeUndefined()
  })

  it('drop to the next surface or the floor when theirs is deleted', () => {
    const { edit, item, level } = chain()
    edit((level) => void delete level.items.tray)
    expect(item('vase')).toMatchObject({
      position: { x: 2400, y: 750, z: 1550 },
      attachedTo: { kind: 'item', itemId: 'table', offset: { x: 400, y: 750, z: 50 }, rotation: 0 },
    })
    edit((level) => void delete level.items.table)
    expect(item('vase').position).toEqual({ x: 2400, y: 0, z: 1550 })
    expect(item('vase').attachedTo).toBeUndefined()
    expect(brokenReferences(level())).toEqual([])
  })

  it('drop together when the lowest one is deleted', () => {
    const { edit, item } = chain()
    edit((level) => void delete level.items.table)
    expect(item('tray').position.y).toBe(0)
    expect(item('vase')).toMatchObject({ position: { y: 20 }, attachedTo: { itemId: 'tray' } })
  })

  it('stay put when they were taken off on purpose', () => {
    const { edit, item } = chain()
    edit((level) => {
      delete level.items.vase!.attachedTo
      level.items.vase!.position = { x: 500, y: 0, z: 500 }
    })
    expect(item('vase').position).toEqual({ x: 500, y: 0, z: 500 })
  })

  it('let go of each other when they stand in a circle', () => {
    const { edit, level } = editable('rectangle', {
      a: box({ x: 1000, y: 0, z: 1000 }, size(500, 500, 500), on('c', 0, 500, 0)),
      b: box({ x: 1000, y: 500, z: 1000 }, size(500, 500, 500), on('a', 0, 500, 0)),
      c: box({ x: 1000, y: 1000, z: 1000 }, size(500, 500, 500), on('b', 0, 500, 0)),
      self: box({ x: 3000, y: 0, z: 1000 }, size(500, 500, 500), on('self', 0, 500, 0)),
      above: box({ x: 1000, y: 1500, z: 1000 }, size(200, 200, 200), on('c', 0, 500, 0)),
    })
    edit((level) => void (level.items.b!.position.x = 1010))
    const { a, b, c, self, above } = level().items
    expect(a!.attachedTo).toBeUndefined()
    expect(self!.attachedTo).toBeUndefined()
    expect([b, c, above].map((item) => item!.attachedTo?.kind)).toEqual(['item', 'item', 'item'])
  })
})

it('leaves free-standing furniture where it is when walls move', () => {
  const { edit, item } = editable('furnished')
  const before = ['table', 'vase', 'sofa', 'tilted', 'bed', 'bedside'].map(item)
  edit((level) => {
    for (const id of ['a', 'b', 'f'] as const) level.nodes[id]!.x += 800
  })
  expect(['table', 'vase', 'sofa', 'tilted', 'bed', 'bedside'].map(item)).toEqual(before)
})
