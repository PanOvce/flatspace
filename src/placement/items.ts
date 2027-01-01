/** What items do to each other: standing on, overlapping, and the free space around them. */
import type { Id, Item, ItemType, Level, PlacementResult, Point, Vec3 } from '@/contracts'
import { registries } from '@/core'
import { carriersOf, halfOn, toLocal } from './attach'
import type { Solid } from './scene'
import {
  add,
  axes,
  type Body,
  bodyOf,
  colliding,
  dot,
  extent,
  planOf,
  sameHeights,
  sub,
  tidy,
} from './shapes'

/** Something this thin on the floor is a rug or a mat, whatever its type says. */
const FLAT = 30

/** How much of an item, in each direction, must be carried by what it stands on. */
const CARRIED = 0.75

/** Undefined for imported models, whose details only the models module knows. */
export const typeOf = (item: Item | undefined): ItemType | undefined =>
  item?.source.kind === 'catalogue' ? registries.itemTypes.get(item.source.typeId) : undefined

const isSolid = (item: Item) => typeOf(item)?.solid ?? true

/** Rugs: things stand on them and people walk over them. */
export const isCovering = (item: Item | undefined, height: number, bottom = 0) =>
  (item !== undefined && !isSolid(item)) || (bottom < 1 && height <= FLAT)

export type Other = Body & { id: Id; item: Item }

/** Everything that can be in the way of an item, without itself and what stands on it. */
export function othersOf(level: Level, itemId?: Id): Other[] {
  const others: Other[] = []
  for (const [id, item] of Object.entries(level.items)) {
    if (id === itemId || isCovering(item, item.size.y, item.position.y)) continue
    if (itemId !== undefined && carriersOf(level.items, item.attachedTo).has(itemId)) continue
    others.push({ id, item, ...bodyOf(item.position, item.size, item.rotationY) })
  }
  return others
}

export const overlapsWith = (body: Body, others: Other[], carriers: Set<Id>): Id[] =>
  others.filter((other) => !carriers.has(other.id) && colliding(body, other)).map(({ id }) => id)

/** Whether the top of `base` carries an item with its centre here. Gives the place on it. */
export function surfaceSpot(base: Item, position: Vec3, size: Vec3, rotationY: number) {
  if (!isSolid(base) || base.attachedTo?.kind === 'ceiling') return undefined
  const at = toLocal(base, position)
  const inside = Math.abs(at.x) <= base.size.x / 2 && Math.abs(at.z) <= base.size.z / 2
  if (!inside) return undefined
  const half = halfOn(size, rotationY - base.rotationY)
  const fits = base.size.x >= 2 * half.x * CARRIED && base.size.z >= 2 * half.y * CARRIED
  return fits ? { at, half, top: base.position.y + base.size.y } : undefined
}

/**
 * Free distance from each edge to the nearest thing in front of it, over the whole width of the
 * item: front, right, back, left. Things that are overlapped already don't count.
 */
export function clearancesOf(
  body: Body,
  rotationY: number,
  others: readonly (Body | Solid)[],
): PlacementResult['clearances'] {
  const { right, front } = axes(rotationY)
  const near = others.filter((other) => sameHeights(body, other))
  const back = (p: Point): Point => ({ x: -p.x, y: -p.y })
  return [front, right, back(front), back(right)].flatMap((ahead) => {
    const across = { x: -ahead.y, y: ahead.x }
    const edge = extent(body.outline, ahead)[1]
    const [low, high] = extent(body.outline, across)
    const middle = (low + high) / 2
    let best: { ahead: number; across: number } | undefined
    for (const { outline } of near) {
      const hit = firstHit(outline, ahead, across, low + 1, high - 1, middle)
      if (!hit || hit.ahead < edge - 1) continue
      const closer = !best || hit.ahead < best.ahead - 0.01
      const nearerMiddle =
        best &&
        Math.abs(hit.ahead - best.ahead) <= 0.01 &&
        Math.abs(hit.across - middle) < Math.abs(best.across - middle)
      if (closer || nearerMiddle) best = hit
    }
    if (!best) return []
    const at = (forward: number): Point => {
      const point = add(add({ x: 0, y: 0 }, ahead, forward), across, best.across)
      return { x: tidy(point.x), y: tidy(point.y) }
    }
    const distance = Math.max(0, best.ahead - edge)
    return [{ from: at(edge), to: at(edge + distance), distance: tidy(distance) }]
  })
}

/** The first point of an outline between two lines, seen along `ahead`. */
function firstHit(
  outline: Point[],
  ahead: Point,
  across: Point,
  low: number,
  high: number,
  middle: number,
) {
  let best: { ahead: number; across: number } | undefined
  const consider = (forward: number, sideways: number) => {
    if (
      !best ||
      forward < best.ahead - 1e-6 ||
      (forward < best.ahead + 1e-6 && Math.abs(sideways - middle) < Math.abs(best.across - middle))
    ) {
      best = { ahead: forward, across: sideways }
    }
  }
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length] as Point
    const [a1, b1] = [dot(a, ahead), dot(b, ahead)]
    const [a2, b2] = [dot(a, across), dot(b, across)]
    const from = Math.max(low, Math.min(a2, b2))
    const to = Math.min(high, Math.max(a2, b2))
    if (from > to) return
    const at = (sideways: number) =>
      Math.abs(b2 - a2) < 1e-9 ? Math.min(a1, b1) : a1 + ((b1 - a1) * (sideways - a2)) / (b2 - a2)
    for (const sideways of [from, to, Math.min(Math.max(middle, from), to)]) {
      consider(at(sideways), sideways)
    }
  })
  return best
}

/** Centre to centre, minus both half diagonals. Less than zero: may overlap. */
export const roughGap = (position: Vec3, size: Vec3, other: Item) => {
  const between = sub(planOf(position), planOf(other.position))
  const reach = Math.hypot(size.x, size.z) + Math.hypot(other.size.x, other.size.z)
  return Math.hypot(between.x, between.y) - reach / 2
}
