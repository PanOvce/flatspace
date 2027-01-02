import type { Rgb } from './sun'

/** The same as `toneMap` in shaders.ts, for tests and calculations. Linear colours. */
export function toneMap(color: Rgb): Rgb {
  const peak = Math.max(...color)
  if (peak <= 0.7) return color
  const mapped = 1 - 0.09 / (peak - 0.4)
  const keep = 1 / (0.12 * (peak - mapped) + 1)
  return color.map((c) => mapped + ((c * mapped) / peak - mapped) * keep) as Rgb
}
