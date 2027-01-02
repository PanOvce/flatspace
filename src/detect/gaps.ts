/** Joins the pieces of a wall across its doors and windows, and says what each gap is. */
import type { SuggestedOpening } from '@/contracts'
import { reaches, type Strip } from './findWalls'

export type Gap = {
  start: number
  end: number
  kind: SuggestedOpening['kind']
  /** Doors: where the leaf opens to, and the end of the gap where it hangs. */
  side?: 'low' | 'high'
  hinge?: 'start' | 'end'
}
export type Bridged = { strip: Strip; gaps: Gap[] }

/** All dark pixels, read along the walls. */
type Scan = { ink: Uint8Array; length: number; lines: number; stride: number; step: number }

/** Widest gap, compared with the thickness of its wall and the size of the whole drawing. */
const WIDEST = 12
const WIDEST_OF_ALL = 0.2
/** Windows show their glass, so they are certain at any usual width. */
const WIDEST_WINDOW = 0.5

const ANGLES = Array.from({ length: 13 }, (_, i) => ((15 + 5 * i) * Math.PI) / 180)

export function bridged(strips: Strip[], crossing: Strip[], scan: Scan): Bridged[] {
  const { ink, length, lines, stride, step } = scan
  const dark = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < length && y < lines && ink[y * step + x * stride] === 1

  const all = [...strips, ...crossing]
  const drawing =
    Math.max(0, ...all.map((s) => s.end)) - Math.min(length, ...all.map((s) => s.start))

  /** The quarter circle of a door, whose centre can be on either face or in the middle. */
  function swing(start: number, end: number, { low, high }: Strip) {
    const radius = end - start
    const slack = Math.max(2, Math.round(radius * 0.05))
    let best: { share: number; side: 'low' | 'high'; hinge: 'start' | 'end' } | undefined
    for (const hinge of ['start', 'end'] as const) {
      for (const side of ['low', 'high'] as const) {
        for (const y of [low, (low + high) / 2, high]) {
          const hits = ANGLES.filter((angle) => {
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
            for (let r = radius - slack; r <= radius + slack; r++) {
              const x = hinge === 'start' ? start + r * cos : end - r * cos
              if (dark(Math.round(x), Math.round(side === 'low' ? y - r * sin : y + r * sin)))
                return true
            }
            return false
          }).length
          const share = hits / ANGLES.length
          if (share >= 0.8 && share > (best?.share ?? 0)) best = { share, side, hinge }
        }
      }
    }
    return best && { side: best.side, hinge: best.hinge }
  }

  function hasGlass(start: number, end: number, { low, high }: Strip) {
    for (let y = low - 2; y < high + 2; y++) {
      let count = 0
      for (let x = start; x < end; x++) if (dark(x, y)) count++
      if (count >= 0.85 * (end - start)) return true
    }
    return false
  }

  /** What is between two pieces of a wall. Undefined if it is too wide to belong to the wall. */
  function gapAt(start: number, end: number, wall: Strip): Gap | undefined {
    const width = end - start
    if (width > WIDEST_WINDOW * drawing) return undefined
    const near = width <= Math.min(WIDEST * (wall.high - wall.low), WIDEST_OF_ALL * drawing)
    const door = near && swing(start, end, wall)
    if (door) return { start, end, kind: 'door', ...door }
    if (hasGlass(start, end, wall)) return { start, end, kind: 'window' }
    return near ? { start, end, kind: 'opening' } : undefined
  }

  const inLine = (a: Strip, b: Strip) =>
    Math.min(a.high, b.high) - Math.max(a.low, b.low) >=
    0.6 * Math.min(a.high - a.low, b.high - b.low)
  const crosses = (c: Strip, s: Strip) => {
    const middle = (s.low + s.high) / 2
    return c.start <= middle && middle <= c.end
  }

  const result: Bridged[] = []
  for (const piece of [...strips].sort((a, b) => a.start - b.start)) {
    const before = result.findLast(({ strip }) => strip.end <= piece.start && inLine(strip, piece))
    const from = before?.strip.end ?? 0
    // Another wall in between ends both, and gets its own gaps below.
    const blocked = crossing.some(
      (c) => crosses(c, piece) && c.low > from + 1 && c.high < piece.start - 1,
    )
    if (before && !blocked) {
      const { strip, gaps } = before
      const thick = piece.end - piece.start > strip.end - strip.start ? piece : strip
      const small = piece.start - from <= 0.5 * (thick.high - thick.low)
      const gap = small ? undefined : gapAt(from, piece.start, thick)
      if (small || gap) {
        if (gap) gaps.push(gap)
        Object.assign(strip, { low: thick.low, high: thick.high, end: piece.end })
        continue
      }
    }
    result.push({ strip: { ...piece }, gaps: [] })
  }

  // A door or window can also reach right up to another wall, without a piece of wall in between.
  for (const { strip, gaps } of result) {
    const walls = crossing.filter((c) => crosses(c, strip))
    const touches = (x: number) => walls.some((c) => reaches(x, c))
    if (!touches(strip.end)) {
      const next = Math.min(...walls.map((c) => c.low).filter((x) => x > strip.end))
      const gap = Number.isFinite(next) ? gapAt(strip.end, next, strip) : undefined
      if (gap && gap.kind !== 'opening') {
        gaps.push(gap)
        strip.end = next
      }
    }
    if (!touches(strip.start)) {
      const last = Math.max(...walls.map((c) => c.high).filter((x) => x < strip.start))
      const gap = Number.isFinite(last) ? gapAt(last, strip.start, strip) : undefined
      if (gap && gap.kind !== 'opening') {
        gaps.unshift(gap)
        strip.start = last
      }
    }
  }
  // From top to bottom, or from left to right.
  return result.sort((a, b) => a.strip.low - b.strip.low || a.strip.start - b.strip.start)
}
