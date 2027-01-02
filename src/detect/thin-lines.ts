/** Removes everything that is thinner than a wall: letters, dimension lines, door swings, glass. */

/** The thinnest wall, compared with the usual thickness in the picture. */
const THINNEST = 0.2

/** How often each line along one axis is dark for how long. Calls `visit` once per dark run. */
function runs(
  mask: Uint8Array,
  [length, lines, stride, step]: readonly [number, number, number, number],
  visit: (first: number, count: number) => void,
) {
  for (let y = 0; y < lines; y++) {
    const base = y * step
    let start = -1
    for (let x = 0; x <= length; x++) {
      const dark = x < length && mask[base + x * stride]
      if (dark && start < 0) start = x
      else if (!dark && start >= 0) {
        visit(base + start * stride, x - start)
        start = -1
      }
    }
  }
}

/** The thickness that covers the most dark area. Large dark areas are not walls and don't count. */
function usualThickness(mask: Uint8Array, width: number, height: number) {
  const limit = Math.ceil(Math.max(width, height) / 12)
  const across = new Uint16Array(mask.length)
  runs(mask, [width, height, 1, width], (first, count) => {
    across.fill(Math.min(count, limit + 1), first, first + count)
  })
  const area = new Float64Array(limit + 2)
  runs(mask, [height, width, width, 1], (first, count) => {
    for (let i = 0, p = first; i < count; i++, p += width) {
      const thickness = Math.min(count, across[p] ?? 0)
      area[thickness] = (area[thickness] ?? 0) + 1
    }
  })
  let total = 0
  for (let t = 1; t <= limit; t++) total += area[t] ?? 0
  let sum = 0
  for (let t = 1; t <= limit; t++) {
    sum += area[t] ?? 0
    if (sum >= total / 2) return t
  }
  return 1
}

/** Fills single light pixels inside a wall, such as those of a scratch. */
function mended(mask: Uint8Array, width: number) {
  const result = mask.slice()
  for (let p = width; p < mask.length - width; p++) {
    if (
      !mask[p] &&
      ((mask[p - 1] && mask[p + 1] && p % width && (p + 1) % width) ||
        (mask[p - width] && mask[p + width]))
    )
      result[p] = 1
  }
  return result
}

/** Keeps the pixels that a dark square of the thinnest wall's thickness can cover. */
export function withoutThinLines(mask: Uint8Array, width: number, height: number) {
  const whole = mended(mask, width)
  const size = Math.max(2, Math.round(usualThickness(whole, width, height) * THINNEST))
  const rows = [width, height, 1, width] as const
  const columns = [height, width, width, 1] as const
  // `corner` marks the upper left corners of all squares that are dark.
  const wide = new Uint8Array(mask.length)
  runs(whole, rows, (first, count) => {
    if (count >= size) wide.fill(1, first, first + count - size + 1)
  })
  const corner = new Uint8Array(mask.length)
  runs(wide, columns, (first, count) => {
    for (let i = 0; i <= count - size; i++) corner[first + i * width] = 1
  })
  // And back: what these squares cover.
  const tall = new Uint8Array(mask.length)
  runs(corner, columns, (first, count) => {
    for (let i = 0; i < count + size - 1; i++) tall[first + i * width] = 1
  })
  const result = new Uint8Array(mask.length)
  runs(tall, rows, (first, count) => result.fill(1, first, first + count + size - 1))
  return result
}
