import { type SampleName, samples } from '@fixtures'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Mount } from '@/contracts'
import { activeLevel, editorStore, emptyProject, projectStore, select, service } from '@/core'
import { addItem, duplicateItem } from './add-item'
import { outlineOf, overlapping } from './find-spot'
import { itemTypes } from './starter-set'

const level = () => activeLevel(projectStore.getState().project)
const item = (id: string | undefined) => level().items[id ?? '']!
const open = (name: SampleName) => projectStore.load(samples[name]())
const roomOf = (id: string | undefined) => {
  const { x, z } = item(id).position
  return service('geometry').roomAt(level(), { x, y: z })
}

beforeAll(loadModules)
beforeEach(() => {
  select()
  editorStore.setState({ notice: null, mode: 'plan', planArea: undefined })
})

describe.each(Object.keys(samples) as SampleName[])('in %s', (name) => {
  it('every type gets a place inside that suits it', () => {
    for (const type of itemTypes) {
      open(name)
      const id = addItem(type.id)
      expect(id, type.id).toBeDefined()
      const { attachedTo } = item(id)
      if (type.mount === 'wall' || type.mount === 'ceiling') {
        expect(attachedTo?.kind, type.id).toBe(type.mount)
      }
      expect(roomOf(id), type.id).toBeDefined()
    }
  })
})

it('puts copies of furniture beside each other', () => {
  open('two-rooms')
  for (let i = 0; i < 5; i++) addItem('catalogue.chair')
  const { project } = projectStore.getState()
  for (const id of Object.keys(level().items)) {
    expect(service('placement').overlaps(level(), project.defaults, id)).toEqual([])
  }
})

it('stays in the room that was selected first', () => {
  open('two-rooms')
  select({ kind: 'room', id: 'bedroom' })
  expect(roomOf(addItem('catalogue.bed'))).toBe('bedroom')
  expect(roomOf(addItem('catalogue.rug'))).toBe('bedroom')
})

it('puts small things on the table', () => {
  open('rectangle')
  const table = addItem('catalogue.table')
  for (const id of ['jar-rice', 'jar-pasta', 'desk-lamp'].map((t) => addItem(`catalogue.${t}`))) {
    expect(item(id).attachedTo).toMatchObject({ kind: 'item', itemId: table })
    expect(item(id).position.y).toBe(750)
  }
})

it('duplicates on the same wall and table, as one undo step', () => {
  open('furnished')
  const wall = (id?: string) => item(id).attachedTo
  const picture = duplicateItem('picture')
  expect(wall(picture)).toMatchObject({ kind: 'wall', wallId: 'a-b', side: 'left' })
  expect(item(picture).position.y).toBeCloseTo(item('picture').position.y)
  expect(wall(duplicateItem('vase'))).toMatchObject({ kind: 'item', itemId: 'table' })
  projectStore.undo()
  projectStore.undo()
  expect(Object.keys(level().items)).toEqual(Object.keys(activeLevel(samples.furnished()).items))
})

it('hangs nothing in the air in an empty project', () => {
  projectStore.load(emptyProject())
  expect(addItem('catalogue.print-mars')).toBeUndefined()
  expect(editorStore.getState().notice).toBe('catalogue:noWall')
  expect(addItem('catalogue.table')).toBeDefined()
})

/** Standing in the plan at `x`, `y`, looking along the yaw. 0 is up on the plan, 90 is left. */
function look(x: number, y: number, yaw: number) {
  service('viewer').setCameraPose({ position: { x, y: 1650, z: y }, yaw, pitch: -10 })
  editorStore.setState({ mode: 'walk' })
}

/** The floor in front of and behind every doorway. */
function doorways() {
  const { nodes, walls, openings } = level()
  return Object.values(openings)
    .filter(({ kind, sill }) => kind !== 'window' && sill === 0)
    .map(({ wallId, offset, width }) => {
      const [a, b] = [nodes[walls[wallId]!.from]!, nodes[walls[wallId]!.to]!]
      const long = Math.hypot(b.x - a.x, b.y - a.y)
      const t = (offset + width / 2) / long
      return outlineOf(
        {
          position: { x: a.x + (b.x - a.x) * t, y: 0, z: a.y + (b.y - a.y) * t },
          rotationY: (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI,
        },
        { x: width, y: 0, z: 1500 },
      )
    })
}

describe.each(Object.keys(samples) as SampleName[])('a set of furniture in %s', (name) => {
  it.each(['plan', 'walk'] as const)('overlaps nothing and keeps doorways clear (%s)', (mode) => {
    open(name)
    const room = Object.values(service('geometry').roomShapes(level())).sort(
      (a, b) => b.area - a.area,
    )[0]!
    if (mode === 'walk') look(room.centre.x, room.centre.y, 30)
    const before = Object.keys(level().items)
    const { project } = projectStore.getState()
    for (const type of ['sofa', 'wardrobe', 'chair', 'print-mars', 'print-dusk']) {
      const id = addItem(`catalogue.${type}`)
      expect(before).not.toContain(id)
      expect(roomOf(id), type).toBe(room.roomId)
      expect(service('placement').overlaps(level(), project.defaults, id!), type).toEqual([])
      const added = item(id)
      for (const doorway of doorways()) {
        expect(overlapping(outlineOf(added, added.size), doorway), type).toBe(false)
      }
    }
    expect(editorStore.getState().notice).toBeNull()
  })
})

it('puts wardrobes, sofas and beds with their back to a wall', () => {
  open('two-rooms')
  for (const type of ['wardrobe', 'sofa', 'shelf']) {
    const { position, rotationY, size } = item(addItem(`catalogue.${type}`))
    const angle = (rotationY * Math.PI) / 180
    const behind = (by: number) => ({
      x: position.x - Math.sin(angle) * (size.z / 2 + by),
      y: position.z - Math.cos(angle) * (size.z / 2 + by),
    })
    expect(service('geometry').roomAt(level(), behind(-10)), type).toBe('living')
    expect(service('geometry').roomAt(level(), behind(10)), type).toBeUndefined()
  }
})

it('puts bathroom pieces and desks with their back to a wall', () => {
  for (const type of ['toilet', 'washbasin', 'bath', 'shower', 'desk']) {
    open('two-rooms')
    const { position, rotationY, size } = item(addItem(`catalogue.${type}`))
    const angle = (rotationY * Math.PI) / 180
    const behind = (by: number) => ({
      x: position.x - Math.sin(angle) * (size.z / 2 + by),
      y: position.z - Math.cos(angle) * (size.z / 2 + by),
    })
    expect(service('geometry').roomAt(level(), behind(-10)), type).toBeDefined()
    expect(service('geometry').roomAt(level(), behind(10)), type).toBeUndefined()
  }
})

it('puts small things on a desk', () => {
  open('rectangle')
  const desk = addItem('catalogue.desk')
  expect(item(addItem('catalogue.desk-lamp')).attachedTo).toMatchObject({ itemId: desk })
})

describe('curtains', () => {
  const window = () => ({ x: 6940, y: 900 + 600 })

  it.each(['plan', 'walk'] as const)('hang in front of a free window (%s)', (mode) => {
    open('two-rooms')
    select({ kind: 'room', id: 'bedroom' })
    // Also when somebody looks the other way.
    if (mode === 'walk') look(5500, 1500, 90)
    const first = item(addItem('catalogue.curtains'))
    expect(first.position.z).toBeCloseTo(window().y, -2)
    expect(first.position.x).toBeGreaterThan(window().x - 200)
    const second = item(addItem('catalogue.curtains'))
    const { project } = projectStore.getState()
    for (const id of Object.keys(level().items))
      expect(service('placement').overlaps(level(), project.defaults, id)).toEqual([])
    expect(second.position).not.toEqual(first.position)
  })
})

describe('in 3D', () => {
  it.each([
    [0, 'd-a'],
    [90, 'a-b'],
    [180, 'b-c'],
    [-90, 'c-d'],
  ])('hangs prints on the wall in view (%s degrees)', (yaw, wallId) => {
    open('rectangle')
    look(2000, 1500, yaw)
    for (let i = 0; i < 2; i++) {
      expect(item(addItem('catalogue.print-mars')).attachedTo).toMatchObject({ wallId })
    }
  })

  it('hangs prints beside a window, not over it', () => {
    open('two-rooms')
    look(4500, 1500, -90)
    const { position, attachedTo } = item(addItem('catalogue.print-mars'))
    expect(attachedTo).toMatchObject({ kind: 'wall', wallId: 'd-e' })
    const window = { from: 3000 - 900 - 1200, to: 3000 - 900 }
    expect(position.z + 250 <= window.from || position.z - 250 >= window.to).toBe(true)
  })

  it('uses the room of the camera, not the selected one', () => {
    open('two-rooms')
    select({ kind: 'room', id: 'living' })
    look(5500, 1500, 0)
    expect(roomOf(addItem('catalogue.chair'))).toBe('bedroom')
    // From above, looking down at the living room.
    service('viewer').setCameraPose({ position: { x: 1500, y: 6000, z: 9000 }, yaw: 0, pitch: -50 })
    expect(roomOf(addItem('catalogue.chair'))).toBe('living')
  })
})

it('uses the room in the middle of the plan when zoomed in', () => {
  open('two-rooms')
  editorStore.setState({ planArea: { from: { x: 4000, y: 500 }, to: { x: 6800, y: 2800 } } })
  expect(roomOf(addItem('catalogue.chair'))).toBe('bedroom')
})

it('still adds furniture when the room is full, and says so', () => {
  open('rectangle')
  for (let i = 0; i < 12; i++) expect(addItem('catalogue.bed')).toBeDefined()
  expect(editorStore.getState().notice).toBe('catalogue:tight')
})

describe('imported models', () => {
  const addModel = (mount: Mount | undefined, x: number, y: number, z: number) =>
    service('catalogue').addItem({
      source: { kind: 'model', assetId: 'any', ...(mount && { mount }) },
      name: 'Own',
      size: { x, y, z },
      position: { x: 0, y: 0, z: 0 },
      rotationY: 0,
      parts: {},
    })
  const overlaps = (id: string | undefined) =>
    service('placement').overlaps(level(), projectStore.getState().project.defaults, id!)
  /** Free floor behind the item. */
  const gap = (id: string | undefined) => {
    const { position, rotationY, size } = item(id)
    const angle = (rotationY * Math.PI) / 180
    const behind = (by: number) => ({
      x: position.x - Math.sin(angle) * (size.z / 2 + by),
      y: position.z - Math.cos(angle) * (size.z / 2 + by),
    })
    const { geometry, room } = { geometry: service('geometry'), room: roomOf(id) }
    let by = 0
    while (by < 5000 && geometry.roomAt(level(), behind(by + 10)) === room) by += 10
    return by
  }

  it.each(Object.keys(samples) as SampleName[])(
    'get a free place that suits them in %s',
    (name) => {
      open(name)
      const added = [
        addModel('floor', 2000, 850, 900),
        addModel('floor', 450, 900, 500),
        addModel('floor', 450, 900, 500),
        addModel('wall', 600, 400, 30),
        addModel('wall', 600, 400, 30),
        addModel('ceiling', 300, 500, 300),
      ]
      for (const id of added) {
        expect(roomOf(id)).toBeDefined()
        expect(overlaps(id)).toEqual([])
        const { source, attachedTo } = item(id)
        const mount = source.kind === 'model' && source.mount
        expect(attachedTo?.kind).toBe(mount === 'floor' ? undefined : mount)
      }
      expect(editorStore.getState().notice).toBeNull()
    },
  )

  it('stand at a wall when they are tall or long, otherwise in the open', () => {
    for (const [x, y, z, atWall] of [
      [1000, 2000, 600, true],
      [2000, 850, 900, true],
      [1600, 450, 400, true],
      [1400, 750, 800, false],
      [450, 900, 500, false],
    ] as const) {
      open('rectangle')
      const behind = gap(addModel('floor', x, y, z))
      if (atWall) expect(behind, `${x} ${y} ${z}`).toBeLessThanOrEqual(10)
      else expect(behind, `${x} ${y} ${z}`).toBeGreaterThan(200)
    }
  })

  it('carry small things when they are as low as a table', () => {
    open('rectangle')
    addModel('floor', 450, 900, 500)
    const table = addModel('floor', 1400, 740, 800)
    const vase = addModel('surface', 150, 300, 150)
    expect(item(vase).attachedTo).toMatchObject({ kind: 'item', itemId: table })
    expect(item(vase).position.y).toBe(740)
  })

  it('go into the room in view, in one undo step, and get selected', () => {
    open('two-rooms')
    look(5500, 1500, 0)
    const before = Object.keys(level().items).length
    const id = addModel('floor', 450, 900, 500)
    expect(roomOf(id)).toBe('bedroom')
    expect(editorStore.getState().selection).toEqual([{ kind: 'item', id }])
    projectStore.undo()
    expect(Object.keys(level().items)).toHaveLength(before)
  })

  it('without a saved placement stand on the floor', () => {
    open('rectangle')
    expect(item(addModel(undefined, 450, 900, 500)).position.y).toBe(0)
  })

  it('may lie under furniture when they are as flat as a rug', () => {
    open('rectangle')
    const table = addModel('floor', 1400, 740, 800)
    const rug = addModel('floor', 2000, 10, 1400)
    expect(overlaps(rug)).toEqual([])
    expect(Math.abs(item(rug).position.x - item(table).position.x)).toBeLessThan(700)
  })

  it('hang nowhere without walls, and say so', () => {
    projectStore.load(emptyProject())
    expect(addModel('wall', 600, 400, 30)).toBeUndefined()
    expect(editorStore.getState().notice).toBe('catalogue:noWall')
    expect(addModel('ceiling', 300, 500, 300)).toBeUndefined()
    expect(editorStore.getState().notice).toBe('catalogue:noSpace')
  })
})
