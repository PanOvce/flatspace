import { type SampleName, samples } from '@fixtures'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { activeLevel, editorStore, emptyProject, projectStore, select, service } from '@/core'
import { addItem, duplicateItem } from './add-item'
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
  editorStore.setState({ notice: null })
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
