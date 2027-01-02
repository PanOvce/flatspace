import { type SampleName, samples } from '@fixtures'
import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { projectSchema } from '@/contracts'
import { activeLevel, projectStore, service } from '@/core'
import { imported, mountOf, start } from './placement'
import { rotate } from './rotate'

beforeAll(loadModules)
const level = () => activeLevel(projectStore.getState().project)
const model = imported({
  mount: 'surface',
  name: 'Pot',
  size: { x: 120, y: 200, z: 120 },
  assetId: 'pot',
  category: 'plants',
  frontRotation: 0,
  triangles: 100,
  parts: [],
})
it.each(Object.keys(samples) as SampleName[])(
  'places, turns and undoes a ceiling lamp in %s',
  (name) => {
    projectStore.load(samples[name]())
    const room = Object.values(service('geometry').roomShapes(level())).sort(
      (a, b) => b.area - a.area,
    )[0]
    if (!room) throw new Error('Sample has no room')
    const { x, y } = room.centre
    const drag = start(service('catalogue').createItem('catalogue.ceiling-lamp'))
    drag.update({ point: { x: x + 50, y: 0, z: y } })
    drag.update({ point: { x, y: 0, z: y } })
    drag.finish()
    expect(level().items[drag.id]?.attachedTo).toEqual({ kind: 'ceiling', roomId: room.roomId })
    rotate(15)
    expect(level().items[drag.id]?.rotationY).toBe(15)
    projectStore.undo()
    expect(level().items[drag.id]?.rotationY).toBe(0)
    projectStore.undo()
    expect(level().items[drag.id]).toBeUndefined()
  },
)

it('remembers a GLB mount on the floor, then follows a rotated table after reload', () => {
  projectStore.load(samples.rectangle())
  const drag = start(model)
  drag.update({ point: { x: 600, y: 0, z: 900 } })
  drag.finish()
  projectStore.load(
    projectSchema.parse(JSON.parse(JSON.stringify(projectStore.getState().project))),
  )
  const pot = level().items[drag.id]
  if (!pot) throw new Error('Missing pot')
  expect(pot.attachedTo).toBeUndefined()
  expect(mountOf(pot)).toBe('surface')
  const table = start(service('catalogue').createItem('catalogue.table'))
  table.update({ point: { x: 2200, y: 0, z: 1700 } })
  table.finish()
  const move = start(pot, drag.id)
  move.update({ point: { x: 2500, y: 0, z: 1700 }, over: { kind: 'item', id: table.id } })
  move.finish()
  expect(level().items[drag.id]?.attachedTo).toMatchObject({ kind: 'item', itemId: table.id })
  const base = level().items[table.id]
  if (!base) throw new Error('Missing table')
  const next = start(base, table.id)
  next.update({ point: { x: 2400, y: 0, z: 1700 } })
  next.finish()
  rotate(90)
  expect(level().items[drag.id]?.position).toMatchObject({ x: 2400, z: 1400 })
})

it('rejects invalid drops and rolls back cancelled movement with dependants', () => {
  projectStore.load(samples.furnished())
  const before = level()
  const picture = start(service('catalogue').createItem('catalogue.print-mars'))
  picture.update({ point: { x: -5000, y: 0, z: -5000 } })
  picture.finish()
  expect(level()).toBe(before)
  const table = before.items.table
  if (!table) throw new Error('Missing table')
  const move = start(table, 'table')
  move.update({ point: { x: 600, y: 0, z: 3500 } })
  expect(level().items.vase?.position).not.toEqual(before.items.vase?.position)
  move.cancel()
  expect(level()).toBe(before)
  expect(projectStore.getState().past).toHaveLength(0)
})
