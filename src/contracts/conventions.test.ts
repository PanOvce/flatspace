import { Euler, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { leftNormal, planToWorld, sunVector, toRadians, worldToPlan } from './conventions'

const rounded = (values: number[]) => values.map((value) => Math.round(value * 1000) / 1000 + 0)

describe('conventions', () => {
  it('puts the left side of a wall going right at the top of the plan', () => {
    const { x, y } = leftNormal({ x: 0, y: 0 }, { x: 500, y: 0 })
    expect(rounded([x, y])).toEqual([0, -1])
  })

  it('converts plan points to 3D and back', () => {
    const [x, y, z] = planToWorld({ x: 1500, y: 2500 }, 300)
    expect([x, y, z]).toEqual([1.5, 0.3, 2.5])
    expect(worldToPlan({ x, z })).toEqual({ x: 1500, y: 2500 })
  })

  it('turns items counter-clockwise on the plan', () => {
    // The front faces down. A quarter turn counter-clockwise on the plan makes it face right.
    const front = new Vector3(0, 0, 1).applyEuler(new Euler(0, toRadians(90), 0))
    expect(rounded(front.toArray())).toEqual([1, 0, 0])
  })

  it('places the sun by compass', () => {
    expect(rounded(sunVector({ elevation: 0, direction: 0 }, 0))).toEqual([0, 0, -1])
    expect(rounded(sunVector({ elevation: 0, direction: 90 }, 0))).toEqual([1, 0, 0])
    expect(rounded(sunVector({ elevation: 0, direction: 0 }, 90))).toEqual([1, 0, 0])
    expect(rounded(sunVector({ elevation: 90, direction: 123 }, 45))).toEqual([0, 1, 0])
  })
})
