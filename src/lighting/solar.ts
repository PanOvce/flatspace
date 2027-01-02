import { type Project, sunVector, toDegrees, toRadians } from '@/contracts'

type SunSettings = Project['sun']

const LATITUDE = toRadians(50)
const sinLat = Math.sin(LATITUDE)
const cosLat = Math.cos(LATITUDE)
const declinations = { summer: 23.44, equinox: 0, winter: -23.44 }
export type Season = keyof typeof declinations
export const seasons = Object.keys(declinations) as Season[]
/** For a sun that was set by hand and so belongs to no season. */
export const DEFAULT_SEASON: Season = 'equinox'
const NOON = 720
const DAY = 1440
export const LAST_MINUTE = DAY - 1
const MINUTES_PER_DEGREE = 4

/** Where the sun stands at any minute of the day. Below the horizon, `elevation` is negative. */
export function solarPosition(season: Season, minute: number) {
  const hour = toRadians((minute - NOON) / MINUTES_PER_DEGREE)
  const dec = toRadians(declinations[season])
  const meridian = Math.cos(dec) * Math.cos(hour)
  const east = -Math.cos(dec) * Math.sin(hour)
  const north = cosLat * Math.sin(dec) - sinLat * meridian
  const up = sinLat * Math.sin(dec) + cosLat * meridian
  return {
    elevation: toDegrees(Math.asin(up)),
    direction: (toDegrees(Math.atan2(east, north)) + 360) % 360,
  }
}

/** The time of day for any sun, and its season unless it was set by hand. */
export function solarTime(sun: Pick<SunSettings, 'elevation' | 'direction'>): {
  season?: Season
  minute: number
} {
  // Undo the latitude rotation in geographic axes, independent of the drawing's orientation.
  const [east, up, south] = sunVector(sun, 0)
  const dec = toDegrees(Math.asin(Math.max(-1, Math.min(1, up * sinLat - south * cosLat))))
  const hour = Math.atan2(-east, up * cosLat + south * sinLat)
  const minute = Math.round(NOON + toDegrees(hour) * MINUTES_PER_DEGREE) % DAY
  // Allow angles rounded to hundredths of a degree.
  const season = seasons.find((id) => Math.abs(declinations[id] - dec) < 0.01)
  return season ? { season, minute } : { minute }
}

export const dayTimes = ['morning', 'day', 'evening', 'night'] as const
export type DayTime = (typeof dayTimes)[number]

/** Sun heights, not clock times, so that they look alike in every season. */
const MORNING_HEIGHT = 10
/** Just after sunset, when the sky glows. */
const EVENING_HEIGHT = -2.5
const NIGHT = 23 * 60

/** Minutes between noon and the moment the sun is this high. */
function minutesFromNoon(season: Season, elevation: number) {
  const dec = toRadians(declinations[season])
  const cos = (Math.sin(toRadians(elevation)) - sinLat * Math.sin(dec)) / (cosLat * Math.cos(dec))
  return Math.round(toDegrees(Math.acos(cos)) * MINUTES_PER_DEGREE)
}

const minuteOf = (time: DayTime, season: Season) =>
  ({
    morning: NOON - minutesFromNoon(season, MORNING_HEIGHT),
    day: NOON,
    evening: NOON + minutesFromNoon(season, EVENING_HEIGHT),
    night: NIGHT,
  })[time]

/** Everything about the sun, so that one click gives the same look whatever was set before. */
export const sunAt = (time: DayTime, season: Season): SunSettings => ({
  ...solarPosition(season, minuteOf(time, season)),
  strength: 1,
})

/** The time of day that gives exactly this sun. */
export function dayTimeOf(sun: SunSettings): DayTime | undefined {
  const { season, minute } = solarTime(sun)
  if (!season || sun.strength !== 1) return
  return dayTimes.find((time) => minuteOf(time, season) === minute)
}

/** The same time of day in another season. */
export function inSeason(sun: SunSettings, season: Season): SunSettings {
  const time = dayTimeOf(sun)
  return time ? sunAt(time, season) : { ...sun, ...solarPosition(season, solarTime(sun).minute) }
}

export function clockTime(minute: number) {
  return [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
