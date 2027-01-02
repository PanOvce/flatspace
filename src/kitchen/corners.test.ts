import { samples } from '@fixtures'
import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { type Item, type Point, toRadians } from '@/contracts'
import { activeLevel, service } from '@/core'
import { layout } from './layout'

beforeAll(loadModules)

/** The corners of a cabinet, 1 mm inside it. */
function corners({ position, size, rotationY }: Item): Point[] {
  const [c, s] = [Math.cos(toRadians(rotationY)), Math.sin(toRadians(rotationY))]
  const [w, d] = [size.x / 2 - 1, size.z / 2 - 1]
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([x = 0, z = 0]) => ({ x: position.x + x * c + z * s, y: position.z + z * c - x * s }))
}
function inside({ x, y }: Point, outline: Point[]) {
  let result = false
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]
    if (b && a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
      result = !result
  })
  return result
}

it.each(Object.entries(samples))(
  'cabinets along a whole wall stay in the rooms of %s',
  (_, make) => {
    const project = make()
    const level = activeLevel(project)
    level.openings = {}
    const shapes = service('geometry').wallShapes(level, project.defaults)
    const rooms = service('geometry').roomShapes(level)
    const outside: string[] = []
    let kitchens = 0
    for (const [id, room] of Object.entries(level.rooms)) {
      for (const wall of room.wallSides) {
        const run = { ...wall, start: 0, end: shapes[wall.wallId]?.length ?? 0 }
        const { items } = layout({
          level,
          defaults: project.defaults,
          runs: [run],
          wallUnits: false,
          appliances: [],
        })
        if (items.length) kitchens++
        const outline = rooms[id]?.outline ?? []
        if (items.some((item) => !corners(item).every((corner) => inside(corner, outline))))
          outside.push(`${id}: ${wall.wallId}, ${wall.side}`)
      }
    }
    expect(kitchens).toBeGreaterThan(3)
    expect(outside).toEqual([])
  },
)
