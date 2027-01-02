import { afterEach, expect, it, vi } from 'vitest'
import { sunVector } from '@/contracts'
import { savedQuality, saveQuality } from './quality'
import { clockTime, daylightRange, seasons, solarPosition, solarTime } from './solar'

it('faces south at noon at the seasonal heights', () => {
  for (const [season, height] of [
    ['summer', 63.44],
    ['equinox', 40],
    ['winter', 16.56],
  ] as const) {
    const sun = solarPosition(season, 720)
    expect(sun.direction).toBeCloseTo(180)
    expect(sun.elevation).toBeCloseTo(height)
  }
})
it('rises east at the equinox and follows north clockwise', () => {
  const sunrise = solarPosition('equinox', 360)
  expect(sunrise.direction).toBeCloseTo(90)
  expect(sunrise.elevation).toBeCloseTo(0)
  expect(sunVector(sunrise, 90)[2]).toBeCloseTo(1)
  expect(clockTime(365)).toBe('06:05')
})
it('recovers all daylight minutes even after rounding both angles', () => {
  for (const season of seasons) {
    const { min, max } = daylightRange(season)
    expect(solarPosition(season, 0)).toEqual(solarPosition(season, min))
    expect(solarPosition(season, 1440)).toEqual(solarPosition(season, max))
    for (let minute = min; minute <= max; minute++) {
      const { elevation, direction } = solarPosition(season, minute)
      expect(
        solarTime({ elevation: +elevation.toFixed(2), direction: +direction.toFixed(2) }),
      ).toEqual({ season, minute })
    }
  }
})
it('leaves manual and night settings alone', () => {
  expect(solarTime({ elevation: 40, direction: 200 })).toBeUndefined()
  expect(solarTime({ elevation: -40, direction: 0 })).toBeUndefined()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})
it('ignores invalid quality and never saves the software fallback', async () => {
  const setItem = vi.fn()
  vi.stubGlobal('localStorage', { getItem: () => 'invalid', setItem })
  const { initialQuality } = await import('./quality')
  expect(initialQuality(() => true)).toBe('low')
  expect(setItem).not.toHaveBeenCalled()
})
it('honours the saved choice on software renderers', async () => {
  const data = new Map()
  vi.stubGlobal('localStorage', { getItem: data.get.bind(data), setItem: data.set.bind(data) })
  saveQuality('low')
  expect(savedQuality()).toBe('low')
  saveQuality('standard')
  const { initialQuality } = await import('./quality')
  expect(initialQuality(() => true)).toBe('standard')
})
it('works when storage is blocked', () => {
  const blocked = () => {
    throw new Error('blocked')
  }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  expect(savedQuality()).toBeUndefined()
  expect(() => saveQuality('low')).not.toThrow()
})
