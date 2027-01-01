import { samples } from '@fixtures'
import { type BufferGeometry, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { leftNormal } from '@/contracts'
import { activeLevel, moduleContext, service } from '@/core'
import geometryModule from '@/geometry/module'
import { flatGeometry, WALL_GROUPS, wallGeometry } from './meshes'

beforeAll(() => geometryModule.setup(moduleContext))

/** Volume enclosed by the triangles. Right only when the surface is closed and faces outwards. */
function volume(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position')
  const at = (i: number) => new Vector3().fromBufferAttribute(position, i)
  let sum = 0
  for (let i = 0; i < position.count; i += 3) sum += at(i).dot(at(i + 1).cross(at(i + 2))) / 6
  return sum
}

describe.each(Object.entries(samples))('meshes of %s', (_, create) => {
  const project = create()
  const level = activeLevel(project)

  it('has side groups that face the right way', () => {
    for (const shape of Object.values(service('geometry').wallShapes(level, project.defaults))) {
      const geometry = wallGeometry(shape)
      const normals = geometry.getAttribute('normal')
      const left = leftNormal(...shape.ends)
      for (const group of geometry.groups) {
        const sign = { [WALL_GROUPS.left]: 1, [WALL_GROUPS.right]: -1 }[group.materialIndex ?? -1]
        if (!sign) continue
        expect(group.count).toBeGreaterThan(0)
        for (let i = group.start; i < group.start + group.count; i++) {
          expect(normals.getX(i) * left.x + normals.getZ(i) * left.y).toBeCloseTo(sign, 2)
        }
      }
    }
  })

  it('has closed walls that face outwards', () => {
    for (const shape of Object.values(service('geometry').wallShapes(level, project.defaults))) {
      const thickness = level.walls[shape.wallId]?.thickness ?? 0
      const solid = shape.blocks.reduce((sum, b) => sum + (b.end - b.start) * (b.top - b.bottom), 0)
      const expected = (solid * thickness) / 1e9
      // Joined corners make a wall a little longer or shorter.
      expect(Math.abs(volume(wallGeometry(shape)) / expected - 1)).toBeLessThan(0.25)
    }
  })

  it('has floors facing up and ceilings facing down, as large as the room', () => {
    for (const room of Object.values(service('geometry').roomShapes(level))) {
      for (const [facing, sign] of [
        ['up', 1],
        ['down', -1],
      ] as const) {
        const geometry = flatGeometry(room.outline, room.holes, 0, facing)
        const normals = geometry.getAttribute('normal')
        for (let i = 0; i < normals.count; i++) expect(normals.getY(i)).toBeCloseTo(sign)
        const position = geometry.getAttribute('position')
        const at = (i: number) => new Vector3().fromBufferAttribute(position, i)
        let area = 0
        for (let i = 0; i < position.count; i += 3) {
          const edge = at(i + 1).sub(at(i))
          area += edge.cross(at(i + 2).sub(at(i))).length() / 2
        }
        expect(area * 1e6).toBeCloseTo(room.area, -1)
      }
    }
  })
})
