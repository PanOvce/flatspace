/** Helpers for the tests of this module. */
import type { Id, Level, Point, Wall } from '@/contracts'
import {
  activeLevel,
  createProjectStore,
  defaultWallFinish,
  emptyLevel,
  emptyProject,
} from '@/core'

export type Pair = [x: number, y: number]
type Lines = Record<Id, [from: Pair, to: Pair, options?: Partial<Wall>]>

/** Adds walls by coordinates. Every wall gets its own nodes, as if nothing had snapped. */
export function addWalls(level: Level, lines: Lines) {
  for (const [id, [from, to, options]] of Object.entries(lines)) {
    level.nodes[`${id}0`] = { x: from[0], y: from[1] }
    level.nodes[`${id}1`] = { x: to[0], y: to[1] }
    level.walls[id] = {
      from: `${id}0`,
      to: `${id}1`,
      thickness: 100,
      left: defaultWallFinish(),
      right: defaultWallFinish(),
      ...options,
    }
  }
}

/** Walls around a rectangle, named `<name>N`, `<name>W`, `<name>S`, `<name>E`. */
export const box = (
  name: string,
  [x1, y1]: Pair,
  [x2, y2]: Pair,
  options?: Partial<Wall>,
): Lines => ({
  [`${name}W`]: [[x1, y1], [x1, y2], options],
  [`${name}S`]: [[x1, y2], [x2, y2], options],
  [`${name}E`]: [[x2, y2], [x2, y1], options],
  [`${name}N`]: [[x2, y1], [x1, y1], options],
})

export const rawLevel = (lines: Lines): Level => {
  const level = emptyLevel()
  addWalls(level, lines)
  return level
}

/** A project store in which the walls were drawn as one edit. */
export function drawn(lines: Lines) {
  const store = createProjectStore(emptyProject())
  store.edit('draw', (level) => addWalls(level, lines))
  return { store, level: () => activeLevel(store.getState().project) }
}

/** Repeatable random numbers (mulberry32). */
export function random(seed: number) {
  let state = seed
  const next = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    between: (low: number, high: number) => low + next() * (high - low),
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)] as T,
  }
}

/** The place in the plan that a position along a wall side stands for. */
export function placeOnWall(level: Level, wallId: Id, side: 'left' | 'right', u: number): Point {
  const wall = level.walls[wallId] as Wall
  const [a, b] = [level.nodes[wall.from], level.nodes[wall.to]] as [Point, Point]
  const [start, end] = side === 'right' ? [a, b] : [b, a]
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  return {
    x: start.x + ((end.x - start.x) * u) / length,
    y: start.y + ((end.y - start.y) * u) / length,
  }
}

type Dice = ReturnType<typeof random>
/** Loose grids make walls meet often, `1` makes them cross anywhere. */
export const pointIn = (dice: Dice, grid: number): Pair => [
  Math.round(dice.between(-4000, 4000) / grid) * grid,
  Math.round(dice.between(-4000, 4000) / grid) * grid,
]

/** Up to 16 random walls, half of the time inside a square room. */
export function randomFlat(seed: number) {
  const dice = random(seed)
  const grid = dice.pick([1000, 500, 1])
  const lines: Parameters<typeof drawn>[0] =
    dice.next() < 0.5 ? box('o', [-4500, -4500], [4500, 4500]) : {}
  const count = 3 + Math.floor(dice.next() * 14)
  for (let i = 0; i < count; i++) {
    const thickness = dice.pick([60, 100, 120, 250, 400])
    const height = dice.next() < 0.15 ? { height: 1100 } : {}
    lines[`w${i}`] = [pointIn(dice, grid), pointIn(dice, grid), { thickness, ...height }]
  }
  return { dice, grid, ...drawn(lines) }
}

export const wallPoints = (level: Level, id: string) => {
  const wall = level.walls[id] as Wall
  return [level.nodes[wall.from], level.nodes[wall.to]] as [Point, Point]
}
