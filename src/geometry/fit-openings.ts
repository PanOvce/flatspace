/**
 * Keeps doors and windows out of the joints at the ends of their wall. A joint covers more of a
 * wall when a wall is drawn or dragged against it, gets thicker or turns to a sharper angle. An
 * opening in there is drawn in the plan but hidden or cut off in 3D.
 *
 * Openings slide just clear of the joint. They get narrower only when there is no room, and are
 * removed when less than `MIN_OPENING` would be left, the same as where a wall is split.
 */
import type { Defaults, Id, Level, Opening } from '@/contracts'
import { MIN_OPENING } from './tidy-walls'
import { tidy } from './vector'
import { joinedWalls } from './walls'

/** In millimetres. Less is rounding. */
const TOLERANCE = 0.5

/** Returns the same openings when all of them fit. */
export function fitOpenings(level: Level, before: Level, defaults: Defaults): Level['openings'] {
  const byWall = new Map<Id, [Id, Opening][]>()
  for (const entry of Object.entries(level.openings)) {
    const list = byWall.get(entry[1].wallId)
    if (list) list.push(entry)
    else byWall.set(entry[1].wallId, [entry])
  }
  if (!byWall.size) return level.openings
  const now = joinedWalls(level, defaults)
  const old = joinedWalls(before, defaults)
  let openings = level.openings
  for (const [wallId, own] of byWall) {
    const clear = now.get(wallId)?.clear
    if (!clear) continue
    const [start, end] = clear
    if (own.every(([, o]) => over(o, start, end) <= TOLERANCE)) continue
    // Only what this edit changed: openings of an older project stay as they were saved.
    const was = old.get(wallId)?.clear
    const same = was?.every((at, i) => Math.abs(at - (clear[i] as number)) <= TOLERANCE)
    if (same && own.every(([id]) => before.openings[id]?.wallId === wallId)) continue
    if (openings === level.openings) openings = { ...openings }
    const kept = arrange(own, start, end)
    for (const [id] of own) {
      const opening = kept.get(id)
      if (opening) openings[id] = opening
      else delete openings[id]
    }
  }
  return openings
}

/** How much of an opening is beyond the clear stretch. */
const over = ({ offset, width }: Opening, start: number, end: number) =>
  Math.max(0, start - offset) + Math.max(0, offset + width - end)

function arrange(own: [Id, Opening][], start: number, end: number): Map<Id, Opening> {
  let missing = own.reduce((sum, [, { width }]) => sum + width, 0) - (end - start)
  const kept = new Map<Id, Opening>()
  for (const [id, opening] of own.toSorted(([, a], [, b]) => a.offset - b.offset)) {
    // Only those that reach into a joint pay for the missing space, each for its own part.
    const less = Math.max(0, Math.min(missing, over(opening, start, end)))
    const width = opening.width - less
    const goes = less > 0 && width < MIN_OPENING
    missing -= goes ? opening.width : less
    if (goes) continue
    kept.set(id, { ...opening, width: tidy(width) })
  }
  let low = start
  for (const opening of kept.values()) {
    opening.offset = Math.max(opening.offset, low)
    low = opening.offset + opening.width
  }
  let high = end
  for (const opening of [...kept.values()].reverse()) {
    opening.offset = tidy(Math.min(opening.offset, high - opening.width))
    high = opening.offset
  }
  return kept
}
