/** STAND-IN (package A): corners, walls, right angles, then a 10 cm grid. */
import type { Level, Point, SnapOptions, SnapResult } from '@/contracts'
import { distance, project } from './vector'

const GRID = 100
const toGrid = (value: number) => Math.round(value / GRID) * GRID

export function snap(level: Level, point: Point, options: SnapOptions): SnapResult {
  const { radius, from, ignoreNodes = [] } = options
  let nearest = { id: '', gap: radius }
  for (const [id, node] of Object.entries(level.nodes)) {
    const gap = distance(node, point)
    if (gap <= nearest.gap && !ignoreNodes.includes(id)) nearest = { id, gap }
  }
  const node = level.nodes[nearest.id]
  if (node) return { point: { ...node }, kind: 'node', nodeId: nearest.id, guides: [] }

  for (const [wallId, wall] of Object.entries(level.walls)) {
    const a = level.nodes[wall.from]
    const b = level.nodes[wall.to]
    if (!a || !b || ignoreNodes.includes(wall.from) || ignoreNodes.includes(wall.to)) continue
    const hit = project(point, a, b)
    if (hit.distance <= radius) return { point: hit.nearest, kind: 'wall', wallId, guides: [] }
  }

  const grid = { x: toGrid(point.x), y: toGrid(point.y) }
  if (from) {
    if (Math.abs(point.x - from.x) <= radius) {
      const end = { x: from.x, y: grid.y }
      return { point: end, kind: 'angle', guides: [[from, end]] }
    }
    if (Math.abs(point.y - from.y) <= radius) {
      const end = { x: grid.x, y: from.y }
      return { point: end, kind: 'angle', guides: [[from, end]] }
    }
  }
  return { point: grid, kind: 'grid', guides: [] }
}
