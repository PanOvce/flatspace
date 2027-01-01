import { samples } from '@fixtures'
import { describe, expect, it } from 'vitest'
import type { Point } from '@/contracts'
import { activeLevel, emptyLevel } from '@/core'
import { gridStep, snap } from './snap'
import { random, rawLevel } from './test-kit'
import { distance } from './vector'

const at = (x: number, y: number): Point => ({ x, y })
const level = rawLevel({
  flat: [[0, 0], [4000, 0], { thickness: 300 }],
  slant: [
    [8000, 0],
    [9000, 2000],
  ],
})

describe('snapping', () => {
  it('prefers a corner to everything else', () => {
    expect(snap(level, at(3950, 40), { radius: 120, from: at(3900, 2000) })).toEqual({
      point: at(4000, 0),
      kind: 'node',
      nodeId: 'flat1',
      guides: [],
    })
  })

  it('lands on walls at round distances, and anywhere inside a thick one', () => {
    const near = { point: at(1000, 0), kind: 'wall', wallId: 'flat' }
    expect(snap(level, at(1030, 90), { radius: 120 })).toMatchObject(near)
    expect(snap(level, at(1001, 140), { radius: 10 })).toMatchObject(near)
    expect(snap(level, at(1001, 170), { radius: 10 }).kind).not.toBe('wall')
  })

  it('meets a wall square to where the line starts', () => {
    const hit = snap(level, at(1260, 60), { radius: 120, from: at(1234, 2000) })
    expect(hit).toMatchObject({ point: at(1234, 0), kind: 'wall', wallId: 'flat' })
    expect(hit.guides).toEqual([[at(1234, 2000), at(1234, 0)]])
  })

  it('draws at 90 and 45 degrees with round lengths', () => {
    const from = at(1234, 5000)
    expect(snap(emptyLevel(), at(3250, 5050), { radius: 120, from })).toMatchObject({
      point: at(3234, 5000),
      kind: 'angle',
      guides: [[from, at(3234, 5000)]],
    })
    const { point, kind } = snap(emptyLevel(), at(2250, 4010), { radius: 120, from })
    expect(kind).toBe('angle')
    expect(point.x - from.x).toBeCloseTo(from.y - point.y)
    expect(distance(point, from)).toBeCloseTo(1400, 1)
  })

  it('draws square to a slanted wall', () => {
    const from = at(9000, 2000)
    const { point, kind } = snap(level, at(7210, 2920), { radius: 120, from })
    expect(kind).toBe('angle')
    // At right angles to (1000, 2000).
    expect((point.x - from.x) * 1000 + (point.y - from.y) * 2000).toBeCloseTo(0, -1)
  })

  it('follows the extension of a wall and the height of other corners', () => {
    expect(snap(level, at(5020, 30), { radius: 120 })).toMatchObject({
      point: at(5000, 0),
      kind: 'angle',
      guides: [[at(4000, 0), at(5000, 0)]],
    })
    const beside = snap(level, at(6020, 2030), { radius: 120 })
    expect(beside.point.y).toBe(2000)
    expect(beside.guides).toEqual([[at(9000, 2000), beside.point]])
    const corner = snap(level, at(4030, 2040), { radius: 120 })
    expect(corner.point).toEqual(at(4000, 2000))
    expect(corner.guides).toHaveLength(2)
  })

  it('falls back to a grid that fits the zoom, and can be turned off', () => {
    expect([300, 120, 60, 12, 2].map(gridStep)).toEqual([100, 100, 50, 10, 1])
    expect(snap(emptyLevel(), at(1234, 5678), { radius: 120 })).toEqual({
      point: at(1200, 5700),
      kind: 'grid',
      guides: [],
    })
    expect(snap(level, at(1.5, 2.5), { radius: 0 })).toEqual({
      point: at(1.5, 2.5),
      kind: 'none',
      guides: [],
    })
  })

  it('leaves out the corner being dragged, with its walls', () => {
    const hit = snap(level, at(4010, 10), { radius: 120, ignoreNodes: ['flat1'] })
    expect(hit.nodeId).toBeUndefined()
    expect(hit.wallId).toBeUndefined()
  })

  it.each(Object.entries(samples))('never jumps far or returns rubbish in %s', (_, create) => {
    const flat = activeLevel(create())
    const before = JSON.stringify(flat)
    const dice = random(7)
    for (let i = 0; i < 2000; i++) {
      const point = at(dice.between(-2000, 12000), dice.between(-2000, 8000))
      const radius = dice.pick([5, 40, 120, 300])
      const from = dice.next() < 0.5 ? at(dice.between(0, 9000), dice.between(0, 7000)) : undefined
      const hit = snap(flat, point, { radius, from })
      expect(Number.isFinite(hit.point.x + hit.point.y)).toBe(true)
      expect(distance(hit.point, point)).toBeLessThanOrEqual(Math.max(radius, 200) * 1.3)
      const keys = hit.guides.map((guide) => JSON.stringify(guide))
      expect(new Set(keys).size).toBe(keys.length)
      // The same question always gets the same answer.
      expect(snap(flat, point, { radius, from })).toEqual(hit)
    }
    expect(JSON.stringify(flat)).toBe(before)
  })
})
