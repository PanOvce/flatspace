import { expect, it } from 'vitest'
import { calibrated } from './session'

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
