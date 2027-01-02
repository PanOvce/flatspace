import { afterEach, describe, expect, it, vi } from 'vitest'
import { sunVector } from '@/contracts'
import { savedQuality, saveQuality } from './quality'
import {
  clockTime,
  dayTimeOf,
  dayTimes,
  inSeason,
  LAST_MINUTE,
  seasons,
  solarPosition,
  solarTime,
  sunAt,
} from './solar'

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
it('recovers every minute of the day even after rounding both angles', () => {
  for (const season of seasons) {
    for (let minute = 0; minute <= LAST_MINUTE; minute++) {
      const { elevation, direction } = solarPosition(season, minute)
      expect(
        solarTime({ elevation: +elevation.toFixed(2), direction: +direction.toFixed(2) }),
      ).toEqual({ season, minute })
    }
  }
})
it('tells the time of a sun that was set by hand, without a season', () => {
  const { season, minute } = solarTime({ elevation: 40, direction: 200 })
  expect(season).toBeUndefined()
  expect(minute).toBeGreaterThan(12 * 60)
  expect(minute).toBeLessThan(14 * 60)
  for (const elevation of [-65, 0, 85, 90]) {
    for (let direction = 0; direction < 360; direction += 45) {
      const at = solarTime({ elevation, direction }).minute
      expect(at).toBeGreaterThanOrEqual(0)
      expect(at).toBeLessThanOrEqual(LAST_MINUTE)
    }
  }
})

describe('times of day', () => {
  it.each(seasons)('are in order, different and recognised in %s', (season) => {
    const minutes = dayTimes.map((time) => solarTime(sunAt(time, season)).minute)
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b))
    for (const time of dayTimes) expect(dayTimeOf(sunAt(time, season))).toBe(time)
    const [morning, day, evening, night] = dayTimes.map((time) => sunAt(time, season))
    expect(morning?.direction).toBeLessThan(180)
    expect(morning?.elevation).toBeLessThan(day?.elevation ?? 0)
    expect(evening?.direction).toBeGreaterThan(180)
    expect(night?.elevation).toBeLessThan(-9)
  })
  it('are not recognised when the sun was changed by hand', () => {
    expect(dayTimeOf({ elevation: 40, direction: 200, strength: 1 })).toBeUndefined()
    const day = sunAt('day', 'summer')
    expect(dayTimeOf({ ...day, strength: 0.5 })).toBeUndefined()
    expect(dayTimeOf({ ...day, elevation: day.elevation - 1 })).toBeUndefined()
  })
  it('stay when the season changes, and so does any other time', () => {
    expect(inSeason(sunAt('evening', 'summer'), 'winter')).toEqual(sunAt('evening', 'winter'))
    const other = { ...solarPosition('summer', 615), strength: 0.5 }
    const moved = inSeason(other, 'winter')
    expect(solarTime(moved)).toEqual({ season: 'winter', minute: 615 })
    expect(moved.strength).toBe(0.5)
  })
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
