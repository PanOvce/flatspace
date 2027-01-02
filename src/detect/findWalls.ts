import type { SuggestedOpening, SuggestedWall } from '@/contracts'
import { type Bridged, bridged } from './gaps'
import { withoutThinLines } from './thin-lines'

// Coordinates are pixel boundaries. A strip spans [start,end) on the scan axis.
export type Strip = { start: number; end: number; low: number; high: number }
const centre = (s: Strip) => (s.low + s.high) / 2
/** A strip this many times longer than thick is a wall by itself. */
const SLENDER = 4
/** A shorter one can still be the piece of wall between a door and a corner. */
const STUB = 1.5
/** Connected walls that are all together smaller than this part of the drawing are letters. */
const LETTER = 0.12
/** How dark walls are. Thin lines lose some of that when a picture is made smaller. */
const WALL_INK = 0.45
const LINE_INK = 0.2

/** Whether a wall that ends here meets the other one. Soft edges can leave a narrow gap. */
export const reaches = (end: number, { low, high }: Strip) => {
  const slack = Math.max(1, (high - low) / 10)
  return low - slack <= end && end <= high + slack
}

function maskOf({ width, height, data }: ImageData, darkness: number) {
  const mask = new Uint8Array(width * height)
  const scale = data instanceof Uint8ClampedArray ? 255 : 1
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    // Luma composited onto white, including transparent PNG backgrounds.
    const grey = ((data[p] ?? 0) * 3 + (data[p + 1] ?? 0) * 6 + (data[p + 2] ?? 0)) / 10
    mask[i] = (scale - grey) * (data[p + 3] ?? 0) > darkness * scale * scale ? 1 : 0
  }
  return mask
}

// Join overlapping runs on successive scan lines. Keep their common span so
// a door swing or a stray line touching one edge cannot lengthen a wall.
function strips(mask: Uint8Array, length: number, lines: number, stride: number, step: number) {
  const minimum = Math.max(8, Math.ceil(Math.max(length, lines) / 120))
  const result: Strip[] = []
  let previous: Strip[] = []
  function finish(s: Strip) {
    const thickness = s.high - s.low
    if (thickness >= 2 && s.end - s.start >= STUB * thickness) result.push(s)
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

/**
 * Strips that touch along their length are one wall whose thickness changes. The longer one counts,
 * and takes the other's thickness too if that covers most of it.
 */
function merged(list: Strip[]) {
  const result: Strip[] = []
  const length = (s: Strip) => s.end - s.start
  for (const strip of [...list].sort((a, b) => length(b) - length(a))) {
    const host = result.find(
      (s) =>
        strip.low <= s.high + 1 &&
        strip.high >= s.low - 1 &&
        Math.min(strip.end, s.end) - Math.max(strip.start, s.start) > 0.8 * length(strip),
    )
    if (!host) result.push({ ...strip })
    else if (length(strip) > 0.6 * length(host)) {
      host.low = Math.min(host.low, strip.low)
      host.high = Math.max(host.high, strip.high)
    }
  }
  return result
}

// At corners trim the outer face, at T joints extend the inner face.
// Choose the nearest intersecting strip without jumping across a white gap.
function suggest({ strip: s, gaps }: Bridged, others: Strip[], vertical: boolean): SuggestedWall[] {
  const c = centre(s)
  let start = s.start,
    end = s.end
  let left = Infinity,
    right = Infinity
  for (const other of others) {
    if (other.start >= s.high || other.end <= s.low) continue
    const cross = centre(other)
    if (reaches(s.start, other) && Math.abs(cross - s.start) < left) {
      start = cross
      left = Math.abs(cross - s.start)
    }
    if (reaches(s.end, other) && Math.abs(cross - s.end) < right) {
      end = cross
      right = Math.abs(cross - s.end)
    }
  }
  const thickness = s.high - s.low
  const joined = Number(left < Infinity) + Number(right < Infinity)
  // A short block is a wall only between two others. Otherwise it is a column or furniture.
  if (end <= start || (s.end - s.start < SLENDER * thickness && joined < 2)) return []
  const point = (v: number) => (vertical ? { x: c, y: v } : { x: v, y: c })
  // Ranking heuristic: favour slender, well-resolved strokes with joined ends.
  const confidence = Math.min(
    0.95,
    0.3 +
      Math.min(0.3, (end - start) / thickness / 60) +
      Math.min(0.15, thickness / 30) +
      0.1 * joined,
  )
  const openings = gaps.map(({ start, end, kind, side, hinge }): SuggestedOpening => {
    const opening = { kind, from: point(start), to: point(end) }
    if (!side) return opening
    // The left of a wall that goes right is up, and the left of one that goes down is right.
    const way = (side === 'low') !== vertical ? 'in' : 'out'
    return { ...opening, swing: `${hinge === 'start' ? 'left' : 'right'}-${way}` }
  })
  return [
    { from: point(start), to: point(end), thickness, confidence, ...(openings[0] && { openings }) },
  ]
}

/** Drops small groups of strokes that touch each other but not the flat. */
function withoutLetters(walls: SuggestedWall[]) {
  type Box = { left: number; right: number; top: number; bottom: number }
  const size = (b: Box) => Math.max(b.right - b.left, b.bottom - b.top)
  const join = (a: Box, b: Box): Box => ({
    left: Math.min(a.left, b.left),
    right: Math.max(a.right, b.right),
    top: Math.min(a.top, b.top),
    bottom: Math.max(a.bottom, b.bottom),
  })
  const boxOf = ({ from, to, thickness }: SuggestedWall): Box => ({
    left: Math.min(from.x, to.x) - thickness / 2,
    right: Math.max(from.x, to.x) + thickness / 2,
    top: Math.min(from.y, to.y) - thickness / 2,
    bottom: Math.max(from.y, to.y) + thickness / 2,
  })
  const near = (a: Box, b: Box) =>
    a.left <= b.right + 1 && b.left <= a.right + 1 && a.top <= b.bottom + 1 && b.top <= a.bottom + 1
  let groups: { boxes: Box[]; whole: Box; walls: SuggestedWall[] }[] = []
  for (const wall of walls) {
    const box = boxOf(wall)
    const touching = groups.filter(({ boxes }) => boxes.some((other) => near(box, other)))
    groups = groups.filter((group) => !touching.includes(group))
    groups.push({
      boxes: [box, ...touching.flatMap(({ boxes }) => boxes)],
      whole: touching.reduce((sum, { whole }) => join(sum, whole), box),
      walls: [wall, ...touching.flatMap((group) => group.walls)],
    })
  }
  const [first, ...rest] = groups.map(({ whole }) => whole)
  if (!first) return walls
  const limit = LETTER * size(rest.reduce(join, first))
  const kept = new Set(groups.flatMap((g) => (size(g.whole) < limit ? [] : g.walls)))
  return walls.filter((wall) => kept.has(wall))
}

export function findWalls(image: ImageData): SuggestedWall[] {
  const { width, height } = image
  const ink = maskOf(image, LINE_INK)
  const mask = withoutThinLines(maskOf(image, WALL_INK), width, height)
  const rows = merged(strips(mask, width, height, 1, width))
  const columns = merged(strips(mask, height, width, width, 1))
  // Bound junction comparisons and review size on heavily patterned pictures.
  if (rows.length + columns.length > 2000) return []
  const across = { ink, length: width, lines: height, stride: 1, step: width }
  const down = { ink, length: height, lines: width, stride: width, step: 1 }
  const horizontal = bridged(rows, columns, across)
  const vertical = bridged(columns, rows, down)
  const strip = (wall: Bridged) => wall.strip
  return withoutLetters([
    ...horizontal.flatMap((wall) => suggest(wall, vertical.map(strip), false)),
    ...vertical.flatMap((wall) => suggest(wall, horizontal.map(strip), true)),
  ])
}
