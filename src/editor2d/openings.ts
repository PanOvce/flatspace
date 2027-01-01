/** Where doors, windows and openings fit on a wall. */
import type { Id, Level, Normalizer, Opening, Point, Side, WallShape } from '@/contracts'
import { add, clamp, cross, distance, dot, nearestOnSegment, roundTo, sub, unit } from './math'

/** A stretch of wall, measured from its `from` node like `Opening.offset`. */
export type Stretch = { start: number; end: number }

export const MIN_OPENING = 100
/** Rounding errors smaller than this don't count as overlapping. */
const TOLERANCE = 0.5

/** The part of a wall between its corners, without what the joining walls cover. */
export function usableStretch({ ends, left, right, length }: WallShape): Stretch {
  const direction = unit(...ends)
  const along = (point: Point) => dot(sub(point, ends[0]), direction)
  const start = clamp(Math.max(along(left[0]), along(right[0])), 0, length)
  const end = clamp(Math.min(along(left[1]), along(right[1])), 0, length)
  return end > start ? { start, end } : { start: 0, end: length }
}

/** What other openings of a wall already take. */
export const takenStretches = (level: Level, wallId: Id, exceptId?: Id): Stretch[] =>
  Object.entries(level.openings)
    .filter(([id, opening]) => opening.wallId === wallId && id !== exceptId)
    .map(([, { offset, width }]) => ({ start: offset, end: offset + width }))
    .sort((a, b) => a.start - b.start)

export function freeStretches(usable: Stretch, taken: Stretch[]): Stretch[] {
  const free: Stretch[] = []
  let start = usable.start
  for (const stretch of taken) {
    if (stretch.start > start) free.push({ start, end: Math.min(stretch.start, usable.end) })
    start = Math.max(start, stretch.end)
  }
  if (start < usable.end) free.push({ start, end: usable.end })
  return free
}

/** The offset nearest to the wanted one where the width fits, or undefined if it fits nowhere. */
export function fitOffset(free: Stretch[], width: number, wanted: number): number | undefined {
  let best: number | undefined
  for (const { start, end } of free) {
    if (end - start < width - TOLERANCE) continue
    const offset = clamp(wanted, start, Math.max(start, end - width))
    if (best === undefined || Math.abs(offset - wanted) < Math.abs(best - wanted)) best = offset
  }
  return best
}

/** Changes the width around the middle. Never wider than the free space it stands in. */
export function resizeOpening(
  free: Stretch[],
  opening: Pick<Opening, 'offset' | 'width'>,
  wanted: number,
): { offset: number; width: number } {
  const centre = opening.offset + opening.width / 2
  const around = free.find(({ start, end }) => start <= centre && centre <= end)
  if (!around) return { offset: opening.offset, width: opening.width }
  const width = clamp(wanted, MIN_OPENING, Math.max(MIN_OPENING, around.end - around.start))
  return { offset: fitOffset([around], width, centre - width / 2) ?? around.start, width }
}

/** The wall at a point, if one is near enough. */
export function wallNear(level: Level, shapes: Record<Id, WallShape>, point: Point, reach: number) {
  let best: { wallId: Id; along: number; side: Side; distance: number } | undefined
  for (const { wallId, ends } of Object.values(shapes)) {
    const hit = nearestOnSegment(point, ...ends)
    const gap = hit.distance - (level.walls[wallId]?.thickness ?? 0) / 2
    if (gap > reach || (best && hit.distance >= best.distance)) continue
    const side = cross(unit(...ends), sub(point, ends[0])) < 0 ? 'left' : 'right'
    best = { wallId, along: hit.along, side, distance: hit.distance }
  }
  return best
}

/** Prefers the middle of the free space, then round distances from the nearer end. */
function snapOffset(free: Stretch[], width: number, wanted: number, step: number, radius: number) {
  const centre = wanted + width / 2
  const around = free.find(({ start, end }) => start <= centre && centre <= end)
  if (!around) return wanted
  const centred = (around.start + around.end - width) / 2
  if (Math.abs(centred - wanted) < radius) return centred
  const last = around.end - width
  return wanted - around.start < last - wanted
    ? around.start + roundTo(wanted - around.start, step)
    : last - roundTo(last - wanted, step)
}

export type OpeningSpot = { wallId: Id; offset: number; side: Side }

/** Where an opening goes for a pointer position. Undefined away from walls or without space. */
export function findSpot(
  level: Level,
  shapes: Record<Id, WallShape>,
  options: {
    point: Point
    width: number
    reach: number
    /** From the opening's middle to where it was grabbed. */
    grab?: number
    exceptId?: Id
    /** Used when no wall is near. */
    fallbackWall?: Id
    /** Without it, the offset follows the pointer exactly. */
    snap?: { step: number; radius: number }
  },
): OpeningSpot | undefined {
  const { point, width, reach, grab = 0, exceptId, fallbackWall, snap } = options
  const wallAt = (id: Id | undefined) => {
    const shape = id ? shapes[id] : undefined
    return shape && wallNear(level, { [shape.wallId]: shape }, point, Number.POSITIVE_INFINITY)
  }
  const near = wallNear(level, shapes, point, reach) ?? wallAt(fallbackWall)
  const shape = near && shapes[near.wallId]
  if (!shape) return undefined
  const free = freeStretches(usableStretch(shape), takenStretches(level, near.wallId, exceptId))
  const wanted = near.along - grab - width / 2
  const snapped = snap ? snapOffset(free, width, wanted, snap.step, snap.radius) : wanted
  const offset = fitOffset(free, width, snapped)
  return offset === undefined ? undefined : { wallId: near.wallId, offset, side: near.side }
}

/**
 * When a wall gets longer or shorter, its openings stay where they are in the flat, whichever end
 * moved. Runs before walls are split, while they still have their old ids.
 */
export const keepOpeningsInPlace: Normalizer = {
  id: 'editor2d.keep-openings',
  order: 5,
  run(draft, { before, after }) {
    if (before.nodes === after.nodes && before.walls === after.walls) return
    for (const [id, opening] of Object.entries(after.openings)) {
      // Whoever changed the opening itself has already decided where it goes.
      if (before.openings[id] !== opening) continue
      const ends = (level: Level) => {
        const wall = level.walls[opening.wallId]
        const from = wall && level.nodes[wall.from]
        const to = wall && level.nodes[wall.to]
        return from && to ? ([from, to] as const) : undefined
      }
      const [was, is] = [ends(before), ends(after)]
      const target = draft.openings[id]
      if (!was || !is || !target) continue
      const [fromMoved, toMoved] = [sub(is[0], was[0]), sub(is[1], was[1])]
      const unmoved = (by: Point) => Math.hypot(by.x, by.y) < TOLERANCE
      if (unmoved(fromMoved) || unmoved(sub(fromMoved, toMoved))) continue
      let { offset } = opening
      if (unmoved(toMoved)) offset += distance(...is) - distance(...was)
      else {
        const centre = add(was[0], unit(...was), opening.offset + opening.width / 2)
        offset = dot(sub(centre, is[0]), unit(...is)) - opening.width / 2
      }
      target.offset = Math.max(0, offset)
    }
  },
}

/** Keeps openings on their wall and apart. Drops those that no longer fit at all. */
export const fitOpenings: Normalizer = {
  id: 'editor2d.fit-openings',
  order: 30,
  run(draft, { before, after }) {
    if (
      before.nodes === after.nodes &&
      before.walls === after.walls &&
      before.openings === after.openings
    ) {
      return
    }
    for (const [wallId, wall] of Object.entries(after.walls)) {
      const [from, to] = [after.nodes[wall.from], after.nodes[wall.to]]
      if (!from || !to) continue
      const length = distance(from, to)
      const ids = Object.keys(after.openings)
        .filter((id) => after.openings[id]?.wallId === wallId)
        .sort((a, b) => (after.openings[a]?.offset ?? 0) - (after.openings[b]?.offset ?? 0))
      let end = 0
      const fits = ids.every((id) => {
        const { offset = 0, width = 0 } = after.openings[id] ?? {}
        const ok = offset >= end - TOLERANCE && offset + width <= length + TOLERANCE
        end = offset + width
        return ok
      })
      if (fits) continue
      const kept: Opening[] = []
      let room = length
      for (const id of ids) {
        const opening = draft.openings[id]
        if (!opening) continue
        opening.width = Math.min(opening.width, length)
        if (opening.width > room || opening.width < MIN_OPENING) delete draft.openings[id]
        else {
          room -= opening.width
          kept.push(opening)
        }
      }
      let start = 0
      for (const opening of kept) {
        opening.offset = Math.max(opening.offset, start)
        start = opening.offset + opening.width
      }
      let limit = length
      for (const opening of kept.reverse()) {
        opening.offset = Math.max(0, Math.min(opening.offset, limit - opening.width))
        limit = opening.offset
      }
    }
  },
}
