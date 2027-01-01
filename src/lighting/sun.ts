/** What the sun and the sky look like for a project. */
import { type Project, sunVector } from '@/contracts'

export type Rgb = [r: number, g: number, b: number]

/**
 * Brightness is in "paint units" in the whole module: a surface lit with 1 is shown in exactly the
 * colour it was painted in, before bright parts are compressed.
 */
export type SunState = {
  /** Towards the sun, in 3D axes. */
  vector: Rgb
  /** Brightness of a surface facing the sun. 0 at night. */
  direct: Rgb
  /** Brightness of the sky compared to a clear day, 0 to 1. Doesn't depend on `sun.strength`. */
  sky: number
  /** Light that is everywhere, so that no room is ever black. */
  base: number
}

const SUN = 2.6
const LOW_SUN: Rgb = [1, 0.58, 0.3]
const HIGH_SUN: Rgb = [1, 0.9, 0.75]
const NIGHT_BASE = 0.12
const DAY_BASE = 0.34

export const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function sunState({ sun, northAngle }: Pick<Project, 'sun' | 'northAngle'>): SunState {
  const height = smoothstep(0, 45, sun.elevation)
  const strength = SUN * sun.strength * smoothstep(-1, 8, sun.elevation)
  const sky = mix(0.03, 1, smoothstep(-8, 18, sun.elevation))
  return {
    vector: sunVector(sun, northAngle),
    direct: LOW_SUN.map((low, i) => strength * mix(low, HIGH_SUN[i] ?? 1, height)) as Rgb,
    sky,
    base: mix(NIGHT_BASE, DAY_BASE, sky),
  }
}
