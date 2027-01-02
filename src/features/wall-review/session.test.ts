import { expect, it } from 'vitest'
import { emptyLevel } from '@/core'
import { addWalls, calibrated } from './session'

it('turns both centreline ends counter-clockwise about the calibrated origin', () => {
  const [wall] = calibrated(
    { assetId: 'test', mmPerPixel: 5, rotation: 90, offset: { x: -40, y: 20 } },
    [{ from: { x: 10, y: 2 }, to: { x: 10, y: 22 }, thickness: 4, confidence: 0.8 }],
  )
  expect(wall?.from.x).toBeCloseTo(-30)
  expect(wall?.from.y).toBeCloseTo(-30)
  expect(wall?.to.x).toBeCloseTo(70)
  expect(wall?.to.y).toBeCloseTo(-30)
  expect(wall?.thickness).toBe(20)
})

it('puts doors and windows where the picture has them, also after an end was moved', () => {
  const level = emptyLevel()
  const wall = {
    from: { x: 500, y: 0 },
    to: { x: 5000, y: 0 },
    thickness: 100,
    confidence: 1,
    openings: [
      { kind: 'door', from: { x: 1000, y: 0 }, to: { x: 1900, y: 0 }, swing: 'left-in' },
      { kind: 'window', from: { x: 4000, y: 0 }, to: { x: 6000, y: 0 } },
      { kind: 'opening', from: { x: 0, y: 0 }, to: { x: 400, y: 0 } },
    ],
  } as const
  addWalls(level, [{ ...wall, openings: [...wall.openings] }], 2600)
  expect(Object.values(level.openings)).toMatchObject([
    { kind: 'door', offset: 500, width: 900, sill: 0, swing: 'left-in' },
    { kind: 'window', offset: 3500, width: 1000, sill: 900 },
  ])
})
