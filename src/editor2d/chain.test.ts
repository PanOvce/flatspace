import { samples } from '@fixtures'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Point } from '@/contracts'
import { emptyProject, projectStore, service } from '@/core'
import { currentLevel, currentShapes } from './current'
import { distance, straightEdges } from './math'
import { createWallTool } from './tools/wall-tool'
import { openSide } from './walls'

const tool = createWallTool({ id: 'test', order: 0, label: '', icon: '' })
const pointer = (x: number, y: number) => ({
  point: { x, y },
  snap: { point: { x, y }, kind: 'none' as const, guides: [] },
  mmPerPixel: 5,
  shift: false,
  alt: false,
})
const press = (key: string) => tool.onKey?.({ key } as KeyboardEvent)
const click = (x: number, y: number) => tool.onDown?.(pointer(x, y))
/** Towards a far point from the last corner, with a length in centimetres. */
function type(from: Point, [x, y]: readonly [number, number], length: string) {
  tool.onMove?.(pointer(from.x + x * 800, from.y + y * 800))
  for (const key of length) press(key)
  press('Enter')
}
const lastNode = () => Object.values(currentLevel().nodes).at(-1) as Point
const ways = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] } as const
type Way = keyof typeof ways

function draw(start: Point, walls: [Way, string][]) {
  click(start.x, start.y)
  walls.forEach(([way, length], i) => {
    type(i ? lastNode() : start, ways[way], length)
  })
}
/** Inside lengths of every room, sorted. */
const insides = () =>
  Object.values(service('geometry').roomShapes(currentLevel())).map(({ outline }) =>
    straightEdges(outline)
      .map(([a, b]) => Math.round(distance(a, b) * 10) / 100)
      .sort((a, b) => a - b),
  )
const isSquare = () =>
  Object.values(currentLevel().walls).every(({ from, to }) => {
    const { [from]: a, [to]: b } = currentLevel().nodes
    return a && b && Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < 0.01
  })

beforeAll(loadModules)
beforeEach(() => {
  tool.onCancel?.()
  projectStore.load(emptyProject())
})

describe('a typed length is the inside size', () => {
  it.each([
    ['counter-clockwise', ['down', 'right', 'up']],
    ['clockwise', ['down', 'left', 'up']],
    ['from another corner', ['right', 'up', 'left']],
  ] as [string, [Way, Way, Way]][])('of a room drawn %s', (_, [a, b, c]) => {
    draw({ x: 0, y: 0 }, [
      [a, '300'],
      [b, '400'],
      [c, '300'],
    ])
    click(0, 0)
    expect(insides()).toEqual([[300, 300, 400, 400]])
    expect(isSquare()).toBe(true)
  })

  it('also when the last wall is typed', () => {
    draw({ x: 0, y: 0 }, [
      ['down', '300'],
      ['right', '400'],
      ['up', '300'],
      ['left', '400'],
    ])
    expect(Object.keys(currentLevel().nodes)).toHaveLength(4)
    expect(insides()).toEqual([[300, 300, 400, 400]])
  })

  // Every corner can be the first one, also those before and after the inner corner.
  const outline: [Way, string][] = [
    ['down', '500'],
    ['right', '600'],
    ['up', '200'],
    ['left', '250'],
    ['up', '300'],
    ['left', '350'],
  ]
  const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' } as const
  it.each([0, 1, 2, 3, 4, 5])('of an L-shaped room, starting at corner %s', (first) => {
    const turned = [...outline.slice(first), ...outline.slice(0, first)]
    for (const walls of [
      turned,
      [...turned].reverse().map(([way, length]): [Way, string] => [opposite[way], length]),
    ]) {
      tool.onCancel?.()
      projectStore.load(emptyProject())
      draw({ x: 0, y: 0 }, walls.slice(0, 5))
      click(0, 0)
      expect(insides()).toEqual([[200, 250, 300, 350, 500, 600]])
      expect(isSquare()).toBe(true)
    }
  })

  it('at every moment, and after giving up', () => {
    const shown = () =>
      Object.values(currentShapes()).map((shape) => Math.round(distance(...openSide(shape))))
    draw({ x: 0, y: 0 }, [['down', '300']])
    expect(shown()).toEqual([3000])
    type(lastNode(), ways.right, '412,5')
    expect(shown()).toEqual([3000, 4125])
    press('Escape')
    expect(shown()).toEqual([3000, 4125])
  })

  it('beside existing walls of another thickness', () => {
    projectStore.load(samples['two-rooms']())
    // From the middle of the 30 cm wall at the right, around a new room.
    draw({ x: 7000, y: 1000 }, [
      ['right', '200'],
      ['down', '150'],
    ])
    click(7000, lastNode().y)
    expect(insides()).toContainEqual([150, 150, 200, 200])
    // All of it typed: the last wall ends at the existing one.
    projectStore.load(samples['two-rooms']())
    tool.onCancel?.()
    draw({ x: 7000, y: 1000 }, [
      ['right', '200'],
      ['down', '150'],
      ['left', '200'],
    ])
    expect(insides()).toContainEqual([150, 150, 200, 200])
  })

  it('changes nothing where corners are clicked', () => {
    click(0, 0)
    click(0, 3000)
    click(4000, 3000)
    click(4000, 0)
    click(0, 0)
    expect(Object.values(currentLevel().nodes)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 3000 },
      { x: 4000, y: 3000 },
      { x: 4000, y: 0 },
    ])
  })

  it('is undone wall by wall', () => {
    draw({ x: 0, y: 0 }, [
      ['down', '300'],
      ['right', '400'],
      ['up', '300'],
    ])
    projectStore.undo()
    type(lastNode(), ways.up, '250')
    click(0, 0)
    expect(Object.keys(currentLevel().walls)).toHaveLength(4)
    projectStore.undo()
    projectStore.undo()
    projectStore.undo()
    expect(Object.values(currentLevel().nodes)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 3000 },
    ])
  })
})
