import type { Rgb } from './sun'

/** The same as `toneMap` in shaders.ts, for tests and calculations. Linear colours. */
export function toneMap(color: Rgb): Rgb {
  const peak = Math.max(...color)
  if (peak < 0.8) return color
  const mapped = 1 - 0.04 / (peak - 0.6)
  const keep = 1 / (0.12 * (peak - mapped) + 1)
  return color.map((c) => mapped + ((c * mapped) / peak - mapped) * keep) as Rgb
}
