/** Walls in 3D: how high, where their faces end, and the blocks between their openings. */
import type { Defaults, Id, Level, Opening, WallBlock, WallShape } from '@/contracts'
import { cachePerStructure, floorPlan } from './floor-plan'
import { joinWalls, outlineOf, type WallEnds } from './joints'
import { faceOfRoom } from './rooms'

/** Walls reach the highest ceiling beside them, also the one of the room they stand free in. */
function wallHeights(level: Level, defaults: Defaults): Record<Id, number> {
  const plan = floorPlan(level)
  const heights: Record<Id, number> = {}
  for (const room of Object.values(level.rooms)) {
    const face = faceOfRoom(plan, room)
    const sides = face ? [face, ...face.islands].flatMap((loop) => loop.halves) : room.wallSides
    for (const { wallId } of sides) {
      heights[wallId] = Math.max(heights[wallId] ?? 0, room.ceilingHeight)
    }
  }
  for (const [id, wall] of Object.entries(level.walls)) {
    heights[id] = wall.height ?? heights[id] ?? defaults.wallHeight
  }
  return heights
}

/**
 * The wall without its openings. `clear` is the part not hidden in the joints at its ends; an
 * opening that reaches into a joint is cut off there. Openings may overlap or stand above others.
 */
export function cutOpenings(
  openings: { offset: number; width: number; sill: number; height: number }[],
  length: number,
  height: number,
  clear: [number, number] = [0, length],
): WallBlock[] {
  const holes = openings
    .map(({ offset, width, sill, height: tall }) => ({
      start: Math.max(clear[0], offset),
      end: Math.min(clear[1], offset + width),
      bottom: Math.max(0, sill),
      top: Math.min(height, sill + tall),
    }))
    .filter((hole) => hole.end - hole.start > 1e-6 && hole.top - hole.bottom > 1e-6)
  const stops = [0, length, ...holes.flatMap(({ start, end }) => [start, end])].sort(
    (a, b) => a - b,
  )
  const blocks: WallBlock[] = []
  for (let i = 1; i < stops.length; i++) {
    const start = stops[i - 1] as number
    const end = stops[i] as number
    if (end - start <= 1e-6) continue
    const middle = (start + end) / 2
    let bottom = 0
    const add = (top: number) => {
      if (top - bottom <= 1e-6) return
      const same = blocks.find((b) => b.end === start && b.bottom === bottom && b.top === top)
      if (same) same.end = end
      else blocks.push({ start, end, bottom, top })
    }
    for (const hole of holes
      .filter((h) => h.start < middle && h.end > middle)
      .sort((a, b) => a.bottom - b.bottom)) {
      add(hole.bottom)
      bottom = Math.max(bottom, hole.top)
    }
    add(height)
  }
  return blocks
}

type Joined = { inputs: unknown[]; heights: Record<Id, number>; ends: Map<Id, WallEnds> }
const cache = cachePerStructure<Joined>()

/** Kept for each set of walls, because fitting the openings and drawing both need it. */
function joined(level: Level, defaults: Defaults): Joined {
  const inputs = [level.rooms, defaults.wallHeight]
  const found = cache.get(level)
  if (found?.inputs.every((input, i) => input === inputs[i])) return found
  const heights = wallHeights(level, defaults)
  return cache.set(level, { inputs, heights, ends: joinWalls(level, heights) })
}

/** The ends of every wall as they are in 3D, where low walls don't cut into high ones. */
export const joinedWalls = (level: Level, defaults: Defaults) => joined(level, defaults).ends

export function wallShapes(level: Level, defaults: Defaults): Record<Id, WallShape> {
  const { heights, ends: all } = joined(level, defaults)
  const openings = new Map<Id, Opening[]>()
  for (const opening of Object.values(level.openings)) {
    const list = openings.get(opening.wallId)
    if (list) list.push(opening)
    else openings.set(opening.wallId, [opening])
  }
  const shapes: Record<Id, WallShape> = {}
  for (const [wallId, ends] of all) {
    const { from, to, length, left, right, clear } = ends
    const height = heights[wallId] as number
    shapes[wallId] = {
      wallId,
      length,
      height,
      left,
      right,
      ends: [from, to],
      outline: outlineOf(ends),
      blocks: cutOpenings(openings.get(wallId) ?? [], length, height, clear),
    }
  }
  return shapes
}
