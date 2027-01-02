import { describe, expect, it } from 'vitest'
import { keysFor, zoomed } from './directions'

describe('keysFor', () => {
  it('has eight directions and a resting place', () => {
    expect(keysFor({ x: 0.1, y: -0.1 })).toEqual([])
    expect(keysFor({ x: 0.1, y: -0.9 })).toEqual(['KeyW'])
    expect(keysFor({ x: 0, y: 0.9 })).toEqual(['KeyS'])
    expect(keysFor({ x: -3, y: 0 })).toEqual(['KeyA'])
    expect(keysFor({ x: 0.6, y: -0.6 })).toEqual(['KeyW', 'KeyD'])
  })
})

describe('zoomed', () => {
  it('makes things twice as large when the fingers move twice as far apart', () => {
    const size = (angle: number) => 1 / Math.tan((angle * Math.PI) / 360)
    expect(size(zoomed(64, 2)) / size(64)).toBeCloseTo(2)
  })
  it('stays within its limits', () => {
    expect(zoomed(64, 0.1)).toBe(64)
    expect(zoomed(64, 100)).toBe(20)
  })
})
