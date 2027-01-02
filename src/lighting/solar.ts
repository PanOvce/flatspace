import { sunVector, toDegrees, toRadians } from '@/contracts'

const LATITUDE = toRadians(50)
const sinLat = Math.sin(LATITUDE)
const cosLat = Math.cos(LATITUDE)
const declinations = { summer: 23.44, equinox: 0, winter: -23.44 }
export type Season = keyof typeof declinations
export const seasons = Object.keys(declinations) as Season[]
const NOON = 720
const MINUTES_PER_DEGREE = 4

export function daylightRange(season: Season) {
  const angle = Math.acos(-Math.tan(LATITUDE) * Math.tan(toRadians(declinations[season])))
  // Whole minutes inside daylight, including exactly 06:00 and 18:00 at the equinox.
  const half = Math.floor(toDegrees(angle) * MINUTES_PER_DEGREE)
  return { min: NOON - half, max: NOON + half }
}

export function solarPosition(season: Season, minute: number) {
  const { min, max } = daylightRange(season)
  const hour = toRadians((Math.max(min, Math.min(max, minute)) - NOON) / MINUTES_PER_DEGREE)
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

export function solarTime(sun: Parameters<typeof sunVector>[0]) {
  // Undo the latitude rotation in geographic axes, independent of the drawing's orientation.
  const [east, up, south] = sunVector(sun, 0)
  const dec = toDegrees(Math.asin(up * sinLat - south * cosLat))
  const hour = Math.atan2(-east, up * cosLat + south * sinLat)
  const minute = Math.round(NOON + toDegrees(hour) * MINUTES_PER_DEGREE)
  // Allow angles rounded to hundredths of a degree.
  const season = seasons.find((id) => Math.abs(declinations[id] - dec) < 0.01)
  if (!season) return
  const { min, max } = daylightRange(season)
  if (minute >= min && minute <= max && sun.elevation >= 0) return { season, minute }
}

export function clockTime(minute: number) {
  return [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
