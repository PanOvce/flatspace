import { samples } from '@fixtures'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Level } from '@/contracts'
import { activeLevel, projectStore, service } from '@/core'
import { standAgainstWalls } from './columns'
import { currentDefaults, currentLevel, currentShapes } from './current'
import { dragOpening, dragWall } from './drags'
import { formatLength, parseAngle, parseLength } from './lengths'
import { distance, straightEdges, uprightAngle } from './math'
import { findSpot, fitOffset, freeStretches, resizeOpening, usableStretch } from './openings'
import { showLevel, viewport, wheelFactor } from './plan-view'
import { snapTape } from './tape'
import {
  innerWall,
  moveCorners,
  resizeInnerWall,
  shiftLine,
  straightLine,
  stretchWall,
} from './walls'

const open = (name: keyof typeof samples) => projectStore.load(samples[name]())
const edit = (recipe: (level: Level) => void) => projectStore.edit('test', recipe)
const pointer = (x: number, y: number, alt = true) => ({
  point: { x, y },
  snap: { point: { x, y }, kind: 'none' as const, guides: [] },
  mmPerPixel: 10,
  shift: false,
  alt,
})
const start = (x: number, y: number) => ({
  level: currentLevel(),
  defaults: currentDefaults(),
  point: { x, y },
})

beforeAll(loadModules)

describe('lengths', () => {
  it('reads centimetres with a comma or a point, and other units', () => {
    expect(['320', '12,5', '12.5', ' 3,2 m', '45 mm', ',5'].map(parseLength)).toEqual([
      3200, 125, 125, 3200, 45, 5,
    ])
    for (const text of ['', '-5', '1.200,5', 'abc', '1e3', '.']) {
      expect(parseLength(text)).toBeUndefined()
    }
    expect(parseAngle('-22,5')).toBe(-22.5)
  })

  it('writes at most a millimetre, in the language of the page', () => {
    expect(formatLength(3885.04, 'en')).toBe('388.5')
    expect(formatLength(12345, 'de')).toBe('1234,5')
    expect(formatLength(-0.01, 'en')).toBe('0')
  })
})

describe('drawing', () => {
  it('never turns text upside down', () => {
    expect([0, 90, 135, 180, 270, -90].map(uprightAngle)).toEqual([0, 90, -45, 0, 90, 90])
  })

  it('joins edges that continue each other', () => {
    const outline = [
      { x: 0, y: 0 },
      { x: 0, y: 5 },
      { x: 0, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
    ]
    expect(straightEdges(outline).map(([a, b]) => distance(a, b))).toEqual([10, 10, 10, 10])
  })

  it('fits the awkward flat between the tools and zoom buttons on short screens', () => {
    const level = activeLevel(samples.awkward())
    const previous = viewport.getState()
    try {
      showLevel(level, 360, 240)
      const { origin, mmPerPixel } = viewport.getState()
      if (!origin) throw Error('Missing plan origin')
      for (const point of Object.values(level.nodes)) {
        const y = (point.y - origin.y) / mmPerPixel
        expect(y).toBeGreaterThanOrEqual(92)
        expect(y).toBeLessThanOrEqual(168)
      }
    } finally {
      viewport.setState(previous, true)
    }
  })

  it.each([960, 1280, 1920])('leaves space beside both panels at %i pixels', (width) => {
    const level = activeLevel(samples.awkward())
    const previous = viewport.getState()
    try {
      showLevel(level, width, 800)
      const { origin, mmPerPixel } = viewport.getState()
      if (!origin) throw Error('Missing plan origin')
      for (const point of Object.values(level.nodes)) {
        const x = (point.x - origin.x) / mmPerPixel
        // The left panel ends at 258 pixels, the right one starts 282 from the edge.
        expect(x).toBeGreaterThanOrEqual(258 + 40)
        expect(x).toBeLessThanOrEqual(width - 282 - 40)
      }
    } finally {
      viewport.setState(previous, true)
    }
  })

  it('zooms faster for a pinch, and never jumps', () => {
    const wheel = (deltaY: number, ctrlKey = false, deltaMode = 0) =>
      wheelFactor({ deltaY, ctrlKey, deltaMode })
    expect(wheel(5, true)).toBeGreaterThan(wheel(5))
    expect(wheel(-100)).toBeLessThan(1)
    expect(wheel(100_000)).toBeLessThan(2)
    expect(wheel(3, false, 1)).toBeCloseTo(wheel(99))
  })
})

describe('walls', () => {
  it('finds all pieces of a straight line', () => {
    open('two-rooms')
    expect(straightLine(currentLevel(), 'c-d')).toEqual({
      walls: ['c-d', 'd-e'],
      nodes: ['c', 'd', 'e'],
    })
    expect(straightLine(currentLevel(), 'g-d').walls).toEqual(['g-d'])
  })

  it('keeps the direction of joining walls when a line moves', () => {
    open('awkward')
    const level = currentLevel()
    // The top wall: its left neighbour is slanted, so that corner slides along it.
    const moves = shiftLine(level, straightLine(level, 'e-a'), 700)
    const a = moves.a!
    expect(Math.abs(a.y)).toBeCloseTo(700)
    const [w, before] = [level.nodes.w!, level.nodes.a!]
    expect((a.x - w.x) / (a.y - w.y)).toBeCloseTo((before.x - w.x) / (before.y - w.y))
  })

  it.each(['from', 'to'] as const)(
    'sets a length by moving the %s end, and stays square',
    (end) => {
      open('rectangle')
      edit((draft) => moveCorners(draft, stretchWall(currentLevel(), 'b-c', end, 500)))
      const { nodes } = currentLevel()
      expect(distance(nodes.b!, nodes.c!)).toBeCloseTo(4500)
      expect(distance(nodes.a!, nodes.d!)).toBeCloseTo(4500)
      expect(nodes.b!.x).toBe(nodes.a!.x)
      expect(nodes.c!.x).toBe(nodes.d!.x)
      expect(nodes.b!.x).toBe(end === 'from' ? -500 : 0)
    },
  )

  it('measures and sets the inside of a wall across pieces', () => {
    open('two-rooms')
    const inner = innerWall(currentLevel(), currentShapes(), 'e-f', 'left')
    // Seen from the bedroom; the living room side of the same line is another piece.
    expect(inner?.length).toBeCloseTo(7000 - 3500 - 150 - 60)
    edit((draft) => {
      if (inner) moveCorners(draft, resizeInnerWall(currentLevel(), inner, { x: 1, y: 0 }, 4000))
    })
    expect(innerWall(currentLevel(), currentShapes(), 'e-f', 'left')?.length).toBeCloseTo(4000)
  })

  it('joins corners that land on each other', () => {
    open('rectangle')
    edit((draft) => moveCorners(draft, { a: { x: 0, y: 3000 } }))
    expect(Object.keys(currentLevel().nodes)).toHaveLength(3)
    expect(Object.keys(currentLevel().walls)).toHaveLength(3)
  })
})

describe('openings', () => {
  const free = freeStretches({ start: 100, end: 3000 }, [{ start: 1000, end: 1800 }])

  it('goes to the nearest free space that is large enough', () => {
    expect(free).toEqual([
      { start: 100, end: 1000 },
      { start: 1800, end: 3000 },
    ])
    expect(fitOffset(free, 800, 0)).toBe(100)
    expect(fitOffset(free, 800, 900)).toBe(200)
    expect(fitOffset(free, 1000, 300)).toBe(1800)
    expect(fitOffset(free, 1300, 300)).toBeUndefined()
  })

  it('grows around its middle, up to its neighbours', () => {
    expect(resizeOpening(free, { offset: 2000, width: 400 }, 600)).toEqual({
      offset: 1900,
      width: 600,
    })
    expect(resizeOpening(free, { offset: 2000, width: 400 }, 9000)).toEqual({
      offset: 1800,
      width: 1200,
    })
  })

  it.each(Object.keys(samples) as (keyof typeof samples)[])(
    'finds only valid places on every wall of %s',
    (name) => {
      open(name)
      const level = currentLevel()
      const shapes = currentShapes()
      for (const shape of Object.values(shapes)) {
        const [a, b] = shape.ends
        for (let part = 0; part <= 1; part += 0.1) {
          const point = { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }
          const spot = findSpot(level, shapes, { point, width: 600, reach: 100 })
          if (!spot) continue
          const usable = usableStretch(shapes[spot.wallId]!)
          expect(spot.offset).toBeGreaterThanOrEqual(usable.start - 1)
          expect(spot.offset + 600).toBeLessThanOrEqual(usable.end + 1)
          for (const other of Object.values(level.openings)) {
            if (other.wallId !== spot.wallId) continue
            const gap = Math.max(
              other.offset - spot.offset - 600,
              spot.offset - other.offset - other.width,
            )
            expect(gap).toBeGreaterThan(-1)
          }
        }
      }
    },
  )

  it('can be dragged onto another wall', () => {
    open('two-rooms')
    const drag = dragOpening(start(7000, 1500), 'east')
    edit((draft) => drag?.step(pointer(7000, 4500))?.recipe(draft))
    expect(currentLevel().openings.east?.wallId).toBe('c-d')
  })

  it('stay where they are when the wall gets longer at its start', () => {
    open('two-rooms')
    const place = () => {
      const { nodes, openings } = currentLevel()
      return nodes.b!.x + openings.south!.offset
    }
    const before = place()
    edit((draft) => moveCorners(draft, stretchWall(currentLevel(), 'b-c', 'from', 800)))
    expect(currentLevel().nodes.b!.x).toBe(-800)
    expect(place()).toBeCloseTo(before)
  })

  it('stay inside their wall however it is dragged', () => {
    for (const name of Object.keys(samples) as (keyof typeof samples)[]) {
      open(name)
      for (const [id, { ends }] of Object.entries(currentShapes())) {
        for (const by of [-2500, -900, 400, 1700]) {
          open(name)
          const [a, b] = ends
          const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
          const drag = dragWall(start(middle.x, middle.y), id)
          edit((draft) => drag.step(pointer(middle.x + by, middle.y + by))?.recipe(draft))
          const level = currentLevel()
          for (const { wallId, offset, width } of Object.values(level.openings)) {
            const wall = level.walls[wallId]!
            const length = distance(level.nodes[wall.from]!, level.nodes[wall.to]!)
            expect(offset).toBeGreaterThanOrEqual(0)
            expect(offset + width).toBeLessThanOrEqual(length + 1)
          }
        }
      }
    }
  })
})

describe('columns and tape', () => {
  beforeEach(() => open('rectangle'))

  it('puts a column flush into a corner, and leaves it alone in the open', () => {
    const size = { x: 300, z: 200 }
    const place = (x: number, y: number) =>
      standAgainstWalls(currentShapes(), { x, y }, size, 0, 60)
    const corner = place(250, 130)
    expect(corner.x).toBeCloseTo(210)
    expect(corner.y).toBeCloseTo(160)
    expect(place(2000, 1500)).toEqual({ x: 2000, y: 1500 })
  })

  it('measures from face to face', () => {
    const edges = Object.values(
      service('geometry').roomShapes(activeLevel(samples.rectangle())),
    ).flatMap(({ outline }) => straightEdges(outline))
    const from = snapTape(edges, { x: 90, y: 1500 }, 50)
    expect(from).toEqual({ x: 60, y: 1500 })
    expect(distance(from, snapTape(edges, { x: 3930, y: 1520 }, 50, from))).toBeCloseTo(3880)
  })
})
