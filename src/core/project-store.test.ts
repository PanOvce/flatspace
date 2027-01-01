import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyProject } from './defaults'
import { activeLevel } from './level'
import { createProjectStore } from './project-store'

const none = { list: () => [] }
const names = (store: ReturnType<typeof createProjectStore>) => store.getState().project.name
const create = () => createProjectStore(emptyProject('start'), none)

describe('project store', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('undoes and redoes edits', () => {
    const store = create()
    store.edit('a', (_, project) => void (project.name = 'a'))
    store.edit('b', (_, project) => void (project.name = 'b'))
    store.undo()
    expect(names(store)).toBe('a')
    store.undo()
    store.undo()
    expect(names(store)).toBe('start')
    store.redo()
    store.redo()
    expect(names(store)).toBe('b')
  })

  it('forgets redo after a new edit, and ignores edits that change nothing', () => {
    const store = create()
    store.edit('a', (_, project) => void (project.name = 'a'))
    store.undo()
    store.edit('same', (_, project) => void (project.name = 'start'))
    expect(store.getState().future).toHaveLength(1)
    expect(store.getState().past).toHaveLength(0)
    store.edit('b', (_, project) => void (project.name = 'b'))
    expect(store.getState().future).toHaveLength(0)
  })

  it('makes a drag one step and applies each update to the starting point', () => {
    const store = create()
    const gesture = store.beginGesture('drag')
    for (const delta of [5, 10, 20]) {
      gesture.update((_, project) => void (project.northAngle += delta))
    }
    expect(store.getState()).toMatchObject({ busy: true, project: { northAngle: 20 } })
    gesture.commit()
    expect(store.getState().past).toHaveLength(1)
    store.undo()
    expect(store.getState().project.northAngle).toBe(0)
  })

  it('cancels a drag, and ignores updates after it ended', () => {
    const store = create()
    const gesture = store.beginGesture('drag')
    gesture.update((_, project) => void (project.name = 'dragged'))
    gesture.cancel()
    gesture.update((_, project) => void (project.name = 'late'))
    gesture.commit()
    expect(names(store)).toBe('start')
    expect(store.getState()).toMatchObject({ busy: false, past: [] })
  })

  it('merges quick edits with the same key only', () => {
    const store = create()
    const rename = (name: string, mergeKey: string) =>
      store.edit('rename', (_, project) => void (project.name = name), { mergeKey })
    rename('a', 'x')
    rename('b', 'x')
    expect(store.getState().past).toHaveLength(1)
    rename('c', 'y')
    vi.advanceTimersByTime(5000)
    rename('d', 'y')
    expect(store.getState().past).toHaveLength(3)
    store.undo()
    store.undo()
    store.undo()
    expect(names(store)).toBe('start')
  })

  it('runs normalizers inside the same undo step', () => {
    const store = createProjectStore(emptyProject(), {
      list: () => [
        {
          id: 'test.square',
          run(draft, { before, after }) {
            if (before.nodes === after.nodes) return
            for (const node of Object.values(draft.nodes)) node.y = node.x
          },
        },
      ],
    })
    const { left, right } = {
      left: { base: { materialId: 'm' }, zones: [] },
      right: { base: { materialId: 'm' }, zones: [] },
    }
    store.edit('wall', (level) => {
      level.nodes.a = { x: 1, y: 0 }
      level.nodes.b = { x: 2, y: 0 }
      level.walls.w = { from: 'a', to: 'b', thickness: 100, left, right }
    })
    expect(activeLevel(store.getState().project).nodes.b).toEqual({ x: 2, y: 2 })
    store.undo()
    expect(activeLevel(store.getState().project).nodes).toEqual({})
  })
})
