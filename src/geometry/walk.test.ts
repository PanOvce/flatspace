import { samples } from '@fixtures'
import { describe, expect, it } from 'vitest'
import type { Level, Point } from '@/contracts'
import { activeLevel } from '@/core'
import { isInRoom, roomShapes } from './rooms'
import { box, random, rawLevel } from './test-kit'
import { distance } from './vector'
import { clearance, walk } from './walk'

const at = (x: number, y: number): Point => ({ x, y })
const options = { radius: 200, openDoors: {} }
type Options = Parameters<typeof walk>[3]

/** Many small steps in one direction, as when a key is held. */
function hold(level: Level, from: Point, dx: number, dy: number, steps: number, extra = {}) {
  const all: Options = { ...options, ...extra }
  let point = from
  for (let i = 0; i < steps; i++) point = walk(level, point, at(point.x + dx, point.y + dy), all)
  return point
}

describe('walking', () => {
  const two = activeLevel(samples['two-rooms']())

  it('stops at a wall and passes an open door', () => {
    // The door `inner` is in wall g-d, at y = 3000 and x from 3900 to 4700. Its face is at 3060.
    const stop = walk(two, at(4300, 3500), at(4300, 2500), options)
    expect(stop.x).toBeCloseTo(4300)
    expect(stop.y).toBeCloseTo(3260, 2)
    const openDoors = { inner: true }
    expect(walk(two, at(4300, 3500), at(4300, 2500), { ...options, openDoors })).toEqual(
      at(4300, 2500),
    )
  })

  it('finds its way into a doorway when it is not aimed at its middle', () => {
    const end = hold(two, at(3950, 3500), 10, -40, 60, { openDoors: { inner: true } })
    expect(end.y).toBeLessThan(2700)
  })

  it('never goes through windows, even low ones', () => {
    // `south` starts 100 above the floor, in the wall at y = 6000.
    const end = hold(two, at(2700, 5000), 0, 50, 100, { openDoors: { south: true } })
    expect(end.y).toBeCloseTo(6000 - 150 - 200, 1)
  })

  it('slides along a slanted wall at full sideways speed', () => {
    const level = rawLevel({
      w: [
        [0, 0],
        [3000, 3000],
      ],
    })
    const end = hold(level, at(1000, 500), 0, 20, 100)
    // Walking down against a 45 degree wall: half of the way is lost, the rest goes along it.
    expect(end.x).toBeGreaterThan(1750)
    expect(clearance(level, end)).toBeCloseTo(200, 2)
  })

  it('slides past the seam of two wall pieces and round an outer corner', () => {
    const level = rawLevel({
      a: [
        [0, 0],
        [1000, 0],
      ],
      b: [
        [1000, 0],
        [2000, 0],
      ],
      c: [
        [2000, 0],
        [2000, 2000],
      ],
    })
    const end = hold(level, at(100, -400), 25, 15, 140)
    expect(end.x).toBeGreaterThan(2200)
    expect(end.y).toBeGreaterThan(300)
  })

  it('stands still in a corner, also a sharp one', () => {
    for (const angle of [90, 60, 30, 15]) {
      const turn = (angle * Math.PI) / 180
      const level = rawLevel({
        a: [
          [0, 0],
          [5000, 0],
        ],
        b: [
          [0, 0],
          [5000 * Math.cos(turn), 5000 * Math.sin(turn)],
        ],
      })
      const start = at(4500 * Math.cos(turn / 2), 4500 * Math.sin(turn / 2))
      const [dx, dy] = [-40 * Math.cos(turn / 2), -40 * Math.sin(turn / 2)]
      const end = hold(level, start, dx, dy, 200)
      expect(clearance(level, end), `${angle}`).toBeGreaterThan(199)
      // A little play is left where the walls are almost parallel.
      expect(distance(hold(level, end, dx, dy, 50), end), `${angle}`).toBeLessThan(5)
    }
  })

  it('goes round obstacles and can leave one it starts in', () => {
    const level = rawLevel({
      far: [
        [9000, 9000],
        [9000, 9500],
      ],
    })
    const table = [at(1000, -500), at(2000, -500), at(2000, 500), at(1000, 500)]
    const obstacles = [table]
    const end = hold(level, at(0, 100), 30, 15, 200, { obstacles })
    expect(end.x).toBeGreaterThan(2200)
    expect(hold(level, at(1500, 0), 0, 50, 20, { obstacles }).y).toBeCloseTo(1000)
    expect(hold(level, at(0, 0), 50, 0, 50, { obstacles }).x).toBeCloseTo(800, 1)
  })

  it('does not step over a half-height wall, but over a threshold', () => {
    const wall = (height: number) => rawLevel({ w: [[0, 0], [3000, 0], { height }] })
    expect(hold(wall(900), at(1500, 1000), 0, -50, 60).y).toBeCloseTo(250, 1)
    expect(hold(wall(150), at(1500, 1000), 0, -50, 60).y).toBeCloseTo(-2000, 1)
  })

  it('lets someone out of a wall, in any direction, but not back in', () => {
    const level = rawLevel(box('r', [0, 0], [4000, 3000], { thickness: 300 }))
    for (let angle = 0; angle < 360; angle += 30) {
      const turn = (angle * Math.PI) / 180
      for (const start of [at(0, 0), at(2000, 20), at(4000, 1500), at(100, 2950)]) {
        const end = hold(level, start, 40 * Math.cos(turn), 40 * Math.sin(turn), 150)
        expect(distance(start, end), `${angle}`).toBeGreaterThan(200)
      }
    }
    // Too close, but not inside: can't go on through the wall.
    expect(hold(level, at(2000, 200), 0, -40, 50).y).toBeGreaterThan(149)
    expect(hold(level, at(2000, 200), 0, 40, 10).y).toBeCloseTo(600)
  })

  it.each(Object.entries(samples))('never gets through or into a wall in %s', (name, create) => {
    const level = activeLevel(create())
    const dice = random(11)
    const rooms = Object.values(roomShapes(level))
    const roomAt = (p: Point) => rooms.find((room) => isInRoom(room, p))?.roomId
    for (let run = 0; run < 40; run++) {
      let point = at(dice.between(500, 6500), dice.between(500, 5500))
      if (clearance(level, point) < 200) continue
      const start = roomAt(point)
      for (let i = 0; i < 60; i++) {
        const turn = dice.between(0, 2 * Math.PI)
        const way = dice.pick([5, 50, 400, 5000])
        const to = at(point.x + way * Math.cos(turn), point.y + way * Math.sin(turn))
        const next = walk(level, point, to, options)
        expect(distance(point, next)).toBeLessThanOrEqual(way * 1.05 + 1)
        expect(clearance(level, next), `${name} run ${run}`).toBeGreaterThan(198.9)
        point = next
      }
      // `awkward` has a plain opening between two rooms, the others have only closed doors.
      if (name !== 'awkward') expect(roomAt(point)).toBe(start)
    }
  })
})
