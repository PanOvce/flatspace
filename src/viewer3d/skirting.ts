/** Skirting boards along the edge of a room, left out at doorways. */
import { leftNormal, type Point } from '@/contracts'
import { MeshBuilder } from './mesh-builder'
import { add, along, distance, dot, edges, signedArea, unit } from './plane'

export const SKIRTING_HEIGHT = 70
const DEPTH = 12

/** A straight board. `closed` tells which ends are visible because they don't meet a corner. */
export type Board = {
  back: [Point, Point]
  front: [Point, Point]
  closed: [boolean, boolean]
}

/** How much longer or shorter the front of a board is where it meets the next wall. */
function mitre(normal: Point, neighbour: Point, direction: Point) {
  const turn = 1 + dot(normal, neighbour)
  // Almost back to back: no corner that could be joined.
  return turn < 0.15 ? 0 : (DEPTH * dot(neighbour, direction)) / turn
}

/** `gaps` are the stretches of wall face that stay free, such as doorways. */
export function skirtingBoards(
  outline: Point[],
  holes: Point[][],
  gaps: readonly [Point, Point][],
): Board[] {
  const boards: Board[] = []
  const loops = [outline, ...holes].map((loop, i) => {
    const clean = loop.filter((p, j) => distance(p, loop.at(j - 1) as Point) > 1)
    // The room has to be on the left all the way round, also round a hole.
    return signedArea(clean) > 0 === (i === 0) ? clean : clean.toReversed()
  })
  for (const loop of loops) {
    const sides = edges(loop)
    sides.forEach(([a, b], i) => {
      const length = distance(a, b)
      const direction = unit(a, b)
      const normal = leftNormal(a, b)
      const previous = leftNormal(...(sides.at(i - 1) as [Point, Point]))
      const next = leftNormal(...(sides[(i + 1) % sides.length] as [Point, Point]))
      const free = gaps
        .filter((gap) =>
          gap.every((p) => Math.abs(dot(add(p, a, -1), normal)) < 2 && distance(...gap) > 1),
        )
        .map((gap) => gap.map((p) => along(p, a, direction)).sort((p, q) => p - q))
        .sort((p, q) => (p[0] ?? 0) - (q[0] ?? 0))
      const board = (from: number, to: number) => {
        if (to - from < 1) return
        const ends = [from, to] as const
        const shifts = [
          from === 0 ? mitre(normal, previous, direction) : 0,
          to === length ? mitre(normal, next, direction) : 0,
        ] as const
        const back = ends.map((s) => add(a, direction, s))
        const front = back.map((p, j) =>
          add(add(p, normal, DEPTH), direction, shifts[j as 0 | 1]),
        )
        boards.push({
          back: back as [Point, Point],
          front: front as [Point, Point],
          closed: [from !== 0, to !== length],
        })
      }
      let position = 0
      for (const [from = 0, to = 0] of free) {
        if (to <= 0 || from >= length) continue
        board(position, Math.max(position, from))
        position = Math.max(position, Math.min(length, to))
      }
      board(position, length)
    })
  }
  return boards
}

export function skirtingGeometry(boards: readonly Board[]) {
  const builder = new MeshBuilder()
  const range: [number, number] = [0, SKIRTING_HEIGHT]
  for (const { back, front, closed } of boards) {
    // Someone facing the wall sees the board's second end on the left.
    builder.panel(0, front[1], front[0], range)
    builder.flat(0, [back[0], back[1], front[1], front[0]], [], SKIRTING_HEIGHT, 'up')
    if (closed[0]) builder.panel(0, front[0], back[0], range)
    if (closed[1]) builder.panel(0, back[1], front[1], range)
  }
  return builder.build()
}
