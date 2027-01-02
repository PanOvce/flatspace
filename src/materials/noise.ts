/** Random patterns that repeat without a seam. Always the same for the same input. */

/** Most values are in range already, and the remainder of fractions is slow. */
export const mod = (value: number, by: number) =>
  value >= 0 && value < by ? value : ((value % by) + by) % by

/** 0 to 1, different for every pair of whole numbers. */
export function hash(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

const ease = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Smooth noise from 0 to 1 that repeats after `px` by `py`, which must be whole numbers. */
export function noise(x: number, y: number, px: number, py: number, seed = 0): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const tx = ease(x - x0)
  const ty = ease(y - y0)
  const left = mod(x0, px)
  const right = mod(x0 + 1, px)
  const low = mod(y0, py)
  const high = mod(y0 + 1, py)
  return mix(
    mix(hash(left, low, seed), hash(right, low, seed), tx),
    mix(hash(left, high, seed), hash(right, high, seed), tx),
    ty,
  )
}

/** Noise with finer and finer detail. `u` and `v` run from 0 to 1 over one repeat. */
export function cloud(u: number, v: number, px: number, py: number, octaves: number, seed = 0) {
  let sum = 0
  let weight = 0
  for (let i = 0; i < octaves; i++) {
    const scale = 2 ** i
    sum += noise(u * px * scale, v * py * scale, px * scale, py * scale, seed + i) / scale
    weight += 1 / scale
  }
  return sum / weight
}

/** The nearest of many scattered points: its distance in cells, and a random number of its own. */
export function nearest(x: number, y: number, px: number, py: number, seed = 0) {
  let distance = Infinity
  let id = 0
  for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      const a = mod(i, px)
      const b = mod(j, py)
      const d = Math.hypot(x - i - hash(a, b, seed), y - j - hash(a, b, seed + 1))
      if (d < distance) {
        distance = d
        id = hash(a, b, seed + 2)
      }
    }
  }
  return { distance, id }
}
