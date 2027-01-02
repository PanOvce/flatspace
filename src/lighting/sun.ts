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
  /** Light of the sky in a window or outdoors, as a colour. */
  skyLight: Rgb
  /** Bluish light that is everywhere at night, in addition to `base`. */
  moon: Rgb
  /** How much of a sunset or sunrise is in the sky, 0 to 1. Only while the sun is below the horizon. */
  glow: number
  /** From 0 while the sun is up to 1 at night. */
  dark: number
}

const SUN = 2.9
const LOW_SUN: Rgb = [1, 0.58, 0.3]
const HIGH_SUN: Rgb = [1, 0.88, 0.7]
const NIGHT_BASE = 0.1
const DAY_BASE = 0.5
/** Almost white: eyes get used to the blue of the sky, and furniture and floors warm it up. */
const SKY: Rgb = [1.02, 1, 0.97]

/** The last light after sunset, and the first before sunrise. */
const GLOW_SKY: Rgb = [0.3, 0.19, 0.12]
const GLOW_SUN: Rgb = [1.1, 0.52, 0.22]
const GLOW_BASE = 0.08
/** It comes from this much above the horizon for each degree the sun is below it. */
const GLOW_HEIGHT = 1.5
/** A part of the plain light turns blue at night. */
const MOON: Rgb = [0.042, 0.062, 0.1]
const MOON_BASE = -0.045

export const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function sunState({ sun, northAngle }: Pick<Project, 'sun' | 'northAngle'>): SunState {
  const height = smoothstep(0, 45, sun.elevation)
  const strength = SUN * sun.strength * smoothstep(-1, 8, sun.elevation)
  const sky = mix(0.03, 1, smoothstep(-8, 18, sun.elevation))
  // Both are 0 while the sun is up. Projects saved before there was an evening must not change.
  const below = Math.max(0, -sun.elevation)
  const glow = smoothstep(0, 2.5, below) * (1 - smoothstep(4, 9, below))
  const dark = smoothstep(2, 9, below)
  return {
    vector: sunVector(
      below && below < 9 ? { ...sun, elevation: below * GLOW_HEIGHT } : sun,
      northAngle,
    ),
    direct: LOW_SUN.map(
      (low, i) =>
        strength * mix(low, HIGH_SUN[i] ?? 1, height) + glow * sun.strength * (GLOW_SUN[i] ?? 0),
    ) as Rgb,
    sky,
    base: mix(NIGHT_BASE, DAY_BASE, sky) + glow * GLOW_BASE + dark * MOON_BASE,
    skyLight: SKY.map((c, i) => c * sky + glow * (GLOW_SKY[i] ?? 0)) as Rgb,
    moon: MOON.map((c) => c * dark) as Rgb,
    glow,
    dark,
  }
}
