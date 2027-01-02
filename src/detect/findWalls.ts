import type { SuggestedWall } from '@/contracts'

// Coordinates are pixel boundaries. A strip spans [start,end) on the scan axis.
type Strip = { start: number; end: number; low: number; high: number }
const centre = (s: Strip) => (s.low + s.high) / 2

function maskOf({ width, height, data }: ImageData) {
  const mask = new Uint8Array(width * height)
  const scale = data instanceof Uint8ClampedArray ? 255 : 1
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    // Luma composited onto white, including transparent PNG backgrounds.
    const grey = ((data[p] ?? 0) * 3 + (data[p + 1] ?? 0) * 6 + (data[p + 2] ?? 0)) / 10
    mask[i] = (scale - grey) * (data[p + 3] ?? 0) > 0.45 * scale * scale ? 1 : 0
  }
  return mask
}

// Join overlapping runs on successive scan lines. Keep their common span so
// a door swing or a stray line touching one edge cannot lengthen a wall.
function strips(mask: Uint8Array, length: number, lines: number, stride: number, step: number) {
  const minimum = Math.max(12, Math.ceil(Math.max(length, lines) / 60))
  const result: Strip[] = []
  let previous: Strip[] = []
  function finish(s: Strip) {
    const thickness = s.high - s.low
    if (thickness >= 2 && s.end - s.start >= 4 * thickness) result.push(s)
  }
  for (let y = 0; y < lines; y++) {
    const current: Strip[] = []
    let cursor = 0
    const base = y * step
    for (let x = 0; x < length; ) {
      if (!mask[base + x * stride]) {
        x++
        continue
      }
      const start = x
      let end = x + 1
      // Bridge single-pixel dropouts only.
      for (x++; x < length && x <= end + 1; x++) {
        if (mask[base + x * stride]) end = x + 1
      }
      if (end - start < minimum) continue
      while ((previous[cursor]?.end ?? Infinity) <= start) {
        const done = previous[cursor++]
        if (done) finish(done)
      }
      const last = previous[cursor]
      if (
        last &&
        Math.min(last.end, end) - Math.max(last.start, start) >=
          0.8 * Math.max(end - start, last.end - last.start)
      ) {
        last.start = Math.max(last.start, start)
        last.end = Math.min(last.end, end)
        last.high++
        current.push(last)
        cursor++
      } else current.push({ start, end, low: y, high: y + 1 })
    }
    for (const done of previous.slice(cursor)) finish(done)
    previous = current
  }
  for (const s of previous) finish(s)
  return result
}

// At corners trim the outer face, at T joints extend the inner face.
// Choose the nearest intersecting strip without jumping across a white gap.
function suggest(s: Strip, others: Strip[], vertical: boolean): SuggestedWall {
  const c = centre(s)
  let start = s.start,
    end = s.end
  let left = Infinity,
    right = Infinity
  for (const other of others) {
    if (other.start >= s.high || other.end <= s.low) continue
    const cross = centre(other)
    if (other.low <= s.start && s.start <= other.high && Math.abs(cross - s.start) < left) {
      start = cross
      left = Math.abs(cross - s.start)
    }
    if (other.low <= s.end && s.end <= other.high && Math.abs(cross - s.end) < right) {
      end = cross
      right = Math.abs(cross - s.end)
    }
  }
  const point = (v: number) => (vertical ? { x: c, y: v } : { x: v, y: c })
  const thickness = s.high - s.low
  // Ranking heuristic: favour slender, well-resolved strokes with joined ends.
  const confidence = Math.min(
    0.95,
    0.3 +
      Math.min(0.3, (end - start) / thickness / 60) +
      Math.min(0.15, thickness / 30) +
      (left < Infinity ? 0.1 : 0) +
      (right < Infinity ? 0.1 : 0),
  )
  return { from: point(start), to: point(end), thickness, confidence }
}

export function findWalls(image: ImageData): SuggestedWall[] {
  const { width, height } = image
  const mask = maskOf(image)
  const horizontal = strips(mask, width, height, 1, width)
  const vertical = strips(mask, height, width, width, 1)
  // Bound junction comparisons and review size on heavily patterned pictures.
  if (horizontal.length + vertical.length > 2000) return []
  return [
    ...horizontal.map((s) => suggest(s, vertical, false)),
    ...vertical.map((s) => suggest(s, horizontal, true)),
  ]
}
