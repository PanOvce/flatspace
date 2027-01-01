import { describe, expect, it } from 'vitest'
import type { Level } from '@/contracts'
import { joinWalls, outlineOf } from './joints'
import { rawLevel } from './test-kit'
import { isSimple, signedArea } from './vector'
import { cutOpenings } from './walls'

/** Walls from one corner at the origin: angle in degrees (clockwise on screen), thickness, length. */
function star(...arms: [angle: number, thickness: number, length?: number][]): Level {
  const level = rawLevel(
    Object.fromEntries(
      arms.map(([angle, thickness, length = 3000], i) => {
        const turn = (angle * Math.PI) / 180
        return [
          `w${i}`,
          [[0, 0], [Math.cos(turn) * length, Math.sin(turn) * length], { thickness }],
        ]
      }),
    ),
  )
  for (const wall of Object.values(level.walls)) wall.from = 'w00'
  return level
}
const ends = (level: Level, heights?: Record<string, number>) =>
  Object.fromEntries(joinWalls(level, heights))
const near = (p: { x: number; y: number }, x: number, y: number) => {
  expect(p.x).toBeCloseTo(x, 3)
  expect(p.y).toBeCloseTo(y, 3)
}

describe('wall joints', () => {
  it('meet in one point on each side of a corner', () => {
    const { w0, w1 } = ends(star([0, 200], [90, 100]))
    // w0 runs right, so its left is up; w1 runs down, so its left is right.
    near(w0!.right[0], 50, 100)
    near(w1!.left[0], 50, 100)
    near(w0!.left[0], -50, -100)
    near(w1!.right[0], -50, -100)
  })

  it('end square where thickness changes in a straight line', () => {
    const { w0, w1 } = ends(star([0, 300], [180, 100]))
    near(w0!.left[0], 0, -150)
    near(w0!.right[0], 0, 150)
    near(w1!.left[0], 0, 50)
    near(w1!.right[0], 0, -50)
  })

  it('stay short where almost straight walls change thickness', () => {
    for (const angle of [170, 175, 179, 181, 185, 190]) {
      for (const wall of Object.values(ends(star([0, 400], [angle, 120])))) {
        for (const p of [wall.left[0], wall.right[0]]) expect(Math.abs(p.x)).toBeLessThan(60)
      }
    }
  })

  it('cut off very sharp tips', () => {
    const { w0 } = ends(star([0, 200], [10, 200]))
    near(w0!.left[0], 0, -100)
  })

  it('never cross themselves, whatever the angles, thicknesses and lengths', () => {
    for (let a = 1; a < 360; a += 7) {
      for (let b = a + 3; b < 360; b += 31) {
        for (const thin of [60, 400]) {
          for (const length of [30, 200, 3000]) {
            const level = star([0, 240, length], [a, thin], [b, 120, 500])
            for (const [id, wall] of joinWalls(level)) {
              const outline = outlineOf(wall)
              expect(isSimple(outline), `${a} ${b} ${thin} ${length} ${id}`).toBe(true)
              expect(Math.abs(signedArea(outline))).toBeGreaterThan(0)
            }
          }
        }
      }
    }
  })

  it('cope with walls on top of each other and without length', () => {
    for (const wall of joinWalls(star([0, 100], [0, 200], [0, 100, 0])).values()) {
      expect(isSimple(outlineOf(wall))).toBe(true)
    }
  })

  it('leave no notch in a full wall above a half-height one', () => {
    const level = star([0, 200], [180, 200], [90, 100])
    near(ends(level).w0!.right[0], 50, 100)
    const { w0, w1, w2 } = ends(level, { w0: 2600, w1: 2600, w2: 1100 })
    near(w0!.right[0], 0, 100)
    near(w1!.left[0], 0, 100)
    near(w2!.left[0], 50, 100)
    near(w2!.right[0], -50, 100)
  })

  it('start a lower wall where the corner of two higher ones ends', () => {
    const { w0, w1, w2 } = ends(star([180, 200], [90, 100], [0, 200]), {
      w0: 2600,
      w1: 2600,
      w2: 2400,
    })
    near(w0!.right[0], 50, -100)
    near(w1!.left[0], 50, -100)
    near(w2!.left[0], 50, -100)
    near(w2!.right[0], 50, 100)
  })
})

describe('openings', () => {
  const door = { offset: 1000, width: 800, sill: 0, height: 2000 }
  it('leave a lintel above a door', () => {
    expect(cutOpenings([door], 3000, 2600)).toEqual([
      { start: 0, end: 1000, bottom: 0, top: 2600 },
      { start: 1000, end: 1800, bottom: 2000, top: 2600 },
      { start: 1800, end: 3000, bottom: 0, top: 2600 },
    ])
  })
  it('may overlap, stand above each other, and hang over the end', () => {
    const blocks = cutOpenings(
      [door, { offset: 1200, width: 400, sill: 2100, height: 300 }, { ...door, offset: 2800 }],
      3000,
      2600,
    )
    expect(blocks.every((b) => b.end > b.start && b.top > b.bottom && b.end <= 3000)).toBe(true)
    const solid = blocks.reduce((sum, b) => sum + (b.end - b.start) * (b.top - b.bottom), 0)
    expect(solid).toBe(3000 * 2600 - 800 * 2000 - 400 * 300 - 200 * 2000)
  })
  it('are cut off inside a joint', () => {
    expect(cutOpenings([{ ...door, offset: 20 }], 3000, 2600, [150, 3000])[0]).toEqual({
      start: 0,
      end: 150,
      bottom: 0,
      top: 2600,
    })
  })
})
