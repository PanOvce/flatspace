import { type SampleName, samples } from '@fixtures'
import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Item, KitchenRequest } from '@/contracts'
import { activeLevel, createProjectStore, newId, service } from '@/core'
import { exchange, kindOf, piecesOf, recognise } from './existing'

beforeAll(loadModules)

const places = (items: Item[]) =>
  items
    .map((i) => [kindOf(i), ...[i.position.x, i.position.z, i.size.x].map(Math.round)].join(' '))
    .sort()

/** Every kitchen that fits somewhere in a sample flat, straight and around corners. */
function kitchens(name: SampleName) {
  const project = samples[name]()
  const level = activeLevel(project)
  const shapes = service('geometry').wallShapes(level, project.defaults)
  return Object.values(level.rooms).flatMap(({ wallSides }) => {
    const spans = wallSides.map((s) => ({ ...s, start: 0, end: shapes[s.wallId]?.length ?? 0 }))
    const corners = spans.flatMap((a) => spans.filter((b) => b !== a).map((b) => [a, b]))
    return [...spans.map((span) => [span]), ...corners].flatMap((runs) => {
      const request: KitchenRequest = {
        level,
        defaults: project.defaults,
        runs,
        wallUnits: true,
        appliances: ['sink'],
      }
      const { items } = service('kitchen').layout(request)
      return items.length ? [{ project, request, items }] : []
    })
  })
}

it.each(Object.keys(samples) as SampleName[])('recognises every kitchen in %s', (name) => {
  const all = kitchens(name)
  expect(all.length).toBeGreaterThan(0)
  for (const { project, request, items } of all) {
    const groupId = items[0]?.groupId ?? ''
    const level = {
      ...request.level,
      items: Object.fromEntries(items.map((item) => [newId(), item])),
    }
    const found = recognise(level, project.defaults, groupId)
    if (!found) throw new Error(`Not recognised: ${JSON.stringify(request.runs)}`)
    expect(found).toMatchObject({
      corner: request.runs.length === 2,
      upper: items.some((i) => kindOf(i) === 'wall'),
      appliances: ['sink'],
    })
    const again = service('kitchen').layout({
      ...request,
      runs: found.second ? [found.first, found.second] : [found.first],
    })
    expect(places(again.items)).toEqual(places(items))
  }
})

it('keeps colours, untouched pieces and what stands on the worktop', () => {
  const { project, request, items } = kitchens('rectangle')[0] as ReturnType<typeof kitchens>[0]
  const store = createProjectStore(project)
  const level = () => activeLevel(store.getState().project)
  const groupId = items[0]?.groupId ?? ''
  const blue = { kind: 'tint', color: '#2255cc' } as const
  store.edit('place', (draft) => {
    for (const item of items)
      draft.items[newId()] = {
        ...item,
        parts: item.parts.front ? { ...item.parts, front: blue } : item.parts,
      }
  })
  const before = level()
  const top = Object.entries(before.items).find(([, i]) => kindOf(i) === 'worktop')
  if (!top) throw new Error('No worktop')
  const { position } = top[1]
  store.edit('lamp', (draft) => {
    draft.items.lamp = {
      ...service('catalogue').createItem('catalogue.desk-lamp'),
      position: { ...position, y: 900 },
      attachedTo: {
        kind: 'item',
        itemId: top[0],
        offset: { x: 0, y: 40, z: 0 },
        rotation: 0,
      },
    }
  })
  // Nothing changes: every piece stays, with its id.
  const ids = () => piecesOf(level(), groupId).map(([id]) => id)
  const first = ids()
  store.edit('same', (draft) => exchange(draft, groupId, service('kitchen').layout(request).items))
  expect(ids()).toEqual(first)

  const next = service('kitchen').layout({
    ...request,
    appliances: ['sink', 'hob', 'fridge'],
  }).items
  store.edit('change', (draft) => exchange(draft, groupId, next))
  const pieces = piecesOf(level(), groupId).map(([, item]) => item)
  expect(places(pieces)).toEqual(places(next))
  for (const { parts } of pieces) if (parts.front) expect(parts.front).toEqual(blue)
  const link = level().items.lamp?.attachedTo
  // It stands on whatever is there now.
  expect(link?.kind === 'item' && level().items[link.itemId]?.groupId).toBe(groupId)
  store.undo()
  expect(ids()).toEqual(first)
})
