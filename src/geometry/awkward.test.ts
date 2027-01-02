/** Flats that are hard to draw: stubs at thick walls, rooms almost cut in two, hidden openings. */
import { samples } from '@fixtures'
import { ShapeUtils, Vector2 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Level, Opening, Point } from '@/contracts'
import { activeLevel, createProjectStore, moduleContext, service } from '@/core'
import { type Floor, floorPlan } from './floor-plan'
import { joinWalls, outlineOf } from './joints'
import module from './module'
import {
  addWalls,
  box,
  drawn,
  type Pair,
  placeOnWall,
  pointIn,
  random,
  randomFlat,
  wallPoints,
} from './test-kit'
import { contains, distance, eachEdge, isSimple, project, signedArea } from './vector'
import { joinedWalls } from './walls'

beforeAll(() => module.setup(moduleContext))

type Lines = Parameters<typeof drawn>[0]
type Dice = ReturnType<typeof random>
const defaults = { wallHeight: 2600, wallThickness: 120 }
const seeds = (count: number) => Array.from({ length: count }, (_, i) => i + 1)
const gapTo = (polygon: Point[], p: Point) => {
  let gap = Infinity
  eachEdge(polygon, (a, b) => {
    gap = Math.min(gap, project(p, a, b).distance)
  })
  return gap
}
const rooms = (level: Level) => Object.values(service('geometry').roomShapes(level))
const sizes = (level: Level) =>
  rooms(level)
    .map(({ area }) => area)
    .sort((a, b) => a - b)

/** The floor as 3D draws it. */
function triangulated({ outline, holes }: Pick<Floor, 'outline' | 'holes'>) {
  const vectors = (points: Point[]) => points.map(({ x, y }) => new Vector2(x, y))
  const all = [outline, ...holes].flat()
  let sum = 0
  for (const corners of ShapeUtils.triangulateShape(vectors(outline), holes.map(vectors))) {
    sum += Math.abs(signedArea(corners.map((i) => all[i] as Point)))
  }
  return sum
}

/** Edges that an outline runs along in both directions: the lines that join pieces of floor. */
function connections(loop: Point[]) {
  const edges: [Point, Point][] = []
  eachEdge(loop, (a, b) => edges.push([a, b]))
  return edges.filter(
    ([a, b]) =>
      distance(a, b) > 1 && edges.some(([c, d]) => distance(a, d) < 0.01 && distance(b, c) < 0.01),
  )
}

describe('a thick wall at a much shorter one', () => {
  it('gets no tip longer than the short wall', () => {
    const { level } = drawn({
      thick: [[-3000, 0], [0, 0], { thickness: 400 }],
      stub: [
        [0, 0],
        [-150, 90],
      ],
    })
    for (const { outline } of Object.values(service('geometry').wallShapes(level(), defaults))) {
      for (const point of outline) expect(point.x).toBeLessThan(50)
    }
  })

  it('keeps the tip of an ordinary sharp corner', () => {
    const { level } = drawn({
      one: [[-3000, 0], [0, 0], { thickness: 400 }],
      other: [[0, 0], [-3000, 1800], { thickness: 400 }],
    })
    const tips = [...joinWalls(level()).values()].flatMap(outlineOf).map(({ x }) => x)
    expect(Math.max(...tips)).toBeGreaterThan(600)
  })

  it('takes its floor from the room behind a thin wall', () => {
    const { level } = drawn({
      ...box('o', [0, 0], [6000, 4000]),
      thin: [
        [3000, 0],
        [3000, 4000],
      ],
      // Its centre line stays left of the thin wall, its right face is 50 mm beyond that wall.
      thick: [[2900, 1000], [2900, 2000], { thickness: 400 }],
    })
    const [left, right] = sizes(level())
    expect(right).toBeCloseTo(2900 * 3900 - 50 * 1000, 0)
    expect(left).toBeCloseTo(2900 * 3900 - 250 * 1000, 0)
  })
})

describe('a room that is almost cut in two', () => {
  const cut = (lines: Lines) =>
    rooms(drawn({ ...box('o', [0, 0], [6000, 3000]), ...lines }).level())
  const whole = 5900 * 2900

  it.each([1, 2, 100])('has a neck of %d mm', (gap) => {
    const shapes = cut({
      a: [
        [3000, 0],
        [3000, 1400],
      ],
      b: [
        [3000, 1400 + gap + 0.5],
        [3000, 3000],
      ],
    })
    expect(shapes).toHaveLength(1)
    expect(shapes[0]?.area).toBeCloseTo(whole - (2900 - gap - 0.5) * 100, 0)
    expect(triangulated(shapes[0]!)).toBeCloseTo(shapes[0]!.area, 0)
  })

  it('joins its parts through the wall between them, not across the floor', () => {
    // The nearest corners of the two parts are far apart, their edges are not.
    const [shape] = cut({
      a: [
        [1000, 50],
        [5000, 2950],
      ],
    })
    const lines = connections(shape!.outline)
    expect(lines.length).toBeGreaterThan(0)
    for (const [a, b] of lines) expect(distance(a, b)).toBeLessThan(130)
  })
})

describe('any flat', () => {
  it('has floors that 3D can fill, with parts joined only inside walls', () => {
    // The last two had parts joined across the floor.
    for (const seed of [...seeds(160), 300, 533]) {
      const level = randomFlat(seed).level()
      const plan = floorPlan(level)
      const walls = [...plan.ends.values()].map(outlineOf)
      for (const face of plan.faces) {
        const floor = plan.floorOf(face)
        if (floor.area < 10_000) continue
        const drawnArea = triangulated(floor)
        expect(Math.abs(drawnArea - floor.area), `seed ${seed}`).toBeLessThan(
          500 + floor.area * 1e-4,
        )
        for (const [a, b] of [floor.outline, ...floor.holes].flatMap(connections)) {
          for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
            const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
            const hidden = walls.some((wall) => contains(wall, p) || gapTo(wall, p) < 1)
            expect(hidden, `seed ${seed} ${JSON.stringify([a, b])}`).toBe(true)
          }
        }
      }
    }
  })

  it('is the same whichever way walls run or are listed, and wherever it lies', () => {
    for (const seed of seeds(80)) {
      const level = randomFlat(seed).level()
      const dice = random(seed)
      const measure = (one: Level) => {
        const plan = floorPlan(one)
        return {
          floors: plan.faces.map((face) => plan.floorOf(face).area).sort((a, b) => a - b),
          walls: Object.keys(level.walls).map((id) =>
            Math.abs(signedArea(outlineOf(plan.ends.get(id)!))),
          ),
        }
      }
      const expected = measure(level)
      for (const far of [0, 1e7]) {
        const walls = Object.entries(level.walls).map(([id, wall]) => {
          const turned = { ...wall, from: wall.to, to: wall.from }
          return { at: dice.next(), id, wall: dice.next() < 0.5 ? turned : wall }
        })
        const found = measure({
          ...level,
          walls: Object.fromEntries(
            walls.sort((a, b) => a.at - b.at).map(({ id, wall }) => [id, wall]),
          ),
          nodes: Object.fromEntries(
            Object.entries(level.nodes).map(([id, p]) => [id, { x: p.x + far, y: p.y - far }]),
          ),
        })
        for (const key of ['floors', 'walls'] as const) {
          expect(found[key]).toHaveLength(expected[key].length)
          found[key].forEach((area, i) => {
            expect(Math.abs(area - expected[key][i]!), `seed ${seed} ${far}`).toBeLessThan(50)
          })
        }
      }
    }
  })

  /** Kinds of walls that plain random ones rarely make. */
  const hard: Record<string, (dice: Dice) => Lines> = {
    'almost parallel and overlapping': (dice) =>
      many(dice, 9, (i) => {
        const [x, y] = pointIn(dice, 500)
        if (i % 3 === 2) return [x, y, x + dice.pick([0, 2, 30]), y + 4000]
        return [x, y, x + 4000, y + dice.pick([0, 1, 3, 20, 80])]
      }),
    'sharp angles at one corner': (dice) =>
      many(dice, 9, (i) => {
        const turn = dice.between(0, 7)
        const [x, y] = [Math.cos(turn), Math.sin(turn)]
        return i % 2 ? [x * 1000, y * 1000, 2000, 0] : [0, 0, x * 3000, y * 3000]
      }),
    'rooms inside rooms': (dice) =>
      Object.assign(
        {},
        ...seeds(8).map((i) =>
          box(`r${i}-`, [-i * 350, -i * 350], [i * 350, i * 350], {
            thickness: dice.pick([60, 120, 400]),
          }),
        ),
      ),
    'stubs, steps and walls without length': (dice) =>
      many(dice, 11, (i) => {
        const [x, y] = [dice.pick([0, 50, 120, 300]), i * 150]
        if (i % 3 === 0) return [x, y, x, y + dice.pick([0, 30, 200, 2000])]
        return [x, y, dice.pick([500, 550, 3000]), y + dice.pick([0, 2, 100])]
      }),
  }
  function many(dice: Dice, count: number, one: (i: number) => number[]): Lines {
    return Object.fromEntries(
      seeds(count).map((i) => {
        const [a = 0, b = 0, c = 0, d = 0] = one(i)
        return [`w${i}`, [[a, b], [c, d], { thickness: dice.pick([20, 100, 400, 1000]) }]]
      }),
    )
  }

  it.each(Object.entries(hard))('survives %s', (_, make) => {
    for (const seed of seeds(40)) {
      const dice = random(seed)
      const far = dice.pick([0, 0, 1e6, -5e7])
      const move = ([x, y]: Pair): Pair => [x + far, y + far]
      const lines = Object.fromEntries(
        Object.entries(make(dice)).map(([id, [a, b, options]]) => [
          id,
          [move(a), move(b), options],
        ]),
      ) as Lines
      const level = drawn(lines).level()
      for (const { outline } of Object.values(service('geometry').wallShapes(level, defaults))) {
        expect(outline.every((p) => Number.isFinite(p.x + p.y))).toBe(true)
        expect(isSimple(outline), `seed ${seed}`).toBe(true)
      }
      for (const room of rooms(level)) {
        const sum = [room.outline, ...room.holes].reduce((all, loop) => all + signedArea(loop), 0)
        expect(Math.abs(sum - room.area), `seed ${seed}`).toBeLessThan(100)
        expect(service('geometry').roomAt(level, room.centre), `seed ${seed}`).toBe(room.roomId)
        // 3D works in metres with limited precision; flats don't lie 50 km from the origin.
        if (!far) expect(Math.abs(triangulated(room) - room.area)).toBeLessThan(500 + sum * 1e-3)
      }
    }
  })
})

describe('openings at the ends of a wall', () => {
  const window = (wallId: string, offset: number, width = 1000): Opening => ({
    wallId,
    kind: 'window',
    offset,
    width,
    height: 1000,
    sill: 900,
    parts: {},
  })
  const corner = (...openings: Opening[]) => {
    const made = drawn({
      w: [
        [0, 0],
        [4000, 0],
      ],
      side: [
        [4000, 0],
        [4000, 3000],
      ],
    })
    made.store.edit('openings', (level) =>
      openings.forEach((opening, i) => {
        level.openings[`o${i}`] = opening
      }),
    )
    return made
  }

  it('slide clear of a wall that is drawn beside them', () => {
    const { store, level } = corner(window('w', 500, 980))
    store.edit('draw', (draft) =>
      addWalls(draft, {
        t: [
          [1500, 0],
          [1500, 2000],
        ],
      }),
    )
    expect(level().openings.o0).toMatchObject({ wallId: 'w', offset: 470, width: 980 })
  })

  it('slide clear of a neighbour that turns or gets thicker, and push others along', () => {
    const { store, level } = corner(window('w', 1900), window('w', 2900))
    store.edit('thicker', (draft) => void (draft.walls.side!.thickness = 400))
    expect(level().openings.o1).toMatchObject({ offset: 2800, width: 1000 })
    expect(level().openings.o0).toMatchObject({ offset: 1800, width: 1000 })
    store.undo()
    store.edit('turn', (draft) => void (draft.nodes[draft.walls.side!.to] = { x: 2000, y: 1000 }))
    const clear = joinedWalls(level(), defaults).get('w')!.clear
    const { offset, width } = level().openings.o1!
    expect(offset + width).toBeCloseTo(clear[1], 2)
    expect(offset + width).toBeLessThan(3800)
    expect(width).toBe(1000)
  })

  it('get narrower only without room, and go when nothing is left', () => {
    const { store, level } = corner(window('w', 0, 3950))
    const gesture = store.beginGesture('thicker')
    gesture.update((draft) => void (draft.walls.side!.thickness = 1000))
    expect(level().openings.o0).toMatchObject({ offset: 0, width: 3500 })
    gesture.update((draft) => void (draft.walls.side!.thickness = 7900))
    expect(level().openings.o0).toBeUndefined()
    // A drag always starts from the beginning, so going back brings it back.
    gesture.update((draft) => void (draft.walls.side!.thickness = 110))
    expect(level().openings.o0).toMatchObject({ offset: 0, width: 3945 })
    gesture.cancel()
    expect(level().openings.o0?.width).toBe(3950)
  })

  it('leave their whole width to the others when they go', () => {
    const { store, level } = corner(window('w', 500, 600), window('w', 1500, 600))
    store.edit('thicker', (draft) => void (draft.walls.side!.thickness = 7400))
    expect(level().openings.o0).toBeUndefined()
    expect(level().openings.o1).toMatchObject({ offset: 0, width: 300 })
  })

  it('stay as they were saved when an edit has nothing to do with them', () => {
    const { store, level } = corner(window('w', 3000))
    expect(level().openings.o0?.offset).toBe(3000)
    store.edit('elsewhere', (draft) =>
      addWalls(draft, {
        t: [
          [0, 5000],
          [900, 5000],
        ],
      }),
    )
    expect(level().openings.o0?.offset).toBe(3000)
  })

  it('may stand above a low wall', () => {
    const { store, level } = corner(window('w', 500, 980))
    store.edit('draw', (draft) =>
      addWalls(draft, { t: [[1500, 0], [1500, 2000], { height: 800 }] }),
    )
    // The low wall doesn't divide the upper one in 3D, where the window is fully visible.
    expect(level().openings.o0).toMatchObject({ offset: 500, width: 980 })
  })

  it.each(Object.entries(samples))('of %s stay when a corner moves a little', (_, create) => {
    const start = activeLevel(create())
    for (const nodeId of Object.keys(start.nodes)) {
      const store = createProjectStore(create())
      store.edit('nudge', (draft) => void (draft.nodes[nodeId]!.y += 1.5))
      const level = activeLevel(store.getState().project)
      for (const [id, opening] of Object.entries(start.openings)) {
        expect(level.openings[id]).toEqual(opening)
      }
    }
  })

  it('are never hidden in a joint after any edit of the walls', () => {
    for (const seed of seeds(40)) {
      const { dice, grid, store, level } = randomFlat(seed)
      store.edit('openings', (draft) => {
        for (const [id, { clear }] of joinedWalls(level(), defaults)) {
          const [start, end] = clear
          if (end - start < 900) continue
          draft.openings[id] = window(id, dice.between(start, end - 800), 800)
        }
      })
      for (const [i, kind] of ['wall', 'thick', 'delete', 'wall', 'thick'].entries()) {
        const before = level()
        store.edit(kind, (draft) => {
          const id = dice.pick(Object.keys(draft.walls))
          if (kind === 'wall')
            addWalls(draft, { [`x${i}`]: [pointIn(dice, grid), pointIn(dice, grid)] })
          else if (kind === 'thick') draft.walls[id]!.thickness = 400
          else delete draft.walls[id]
        })
        const ends = joinedWalls(level(), store.getState().project.defaults)
        for (const [id, opening] of Object.entries(level().openings)) {
          const { clear } = ends.get(opening.wallId)!
          expect(opening.offset, `seed ${seed} ${id}`).toBeGreaterThan(clear[0] - 0.6)
          expect(opening.offset + opening.width, `seed ${seed}`).toBeLessThan(clear[1] + 0.6)
          expect(opening.width).toBeGreaterThanOrEqual(100)
          // It stays on the line of the wall it was in.
          const old = before.openings[id]!
          if (!before.walls[old.wallId]) continue
          const middle = opening.offset + opening.width / 2
          const place = placeOnWall(level(), opening.wallId, 'right', middle)
          expect(project(place, ...wallPoints(before, old.wallId)).distance).toBeLessThan(2.5)
        }
      }
    }
  })
})
