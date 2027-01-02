import { samples } from '@fixtures'
import { type BufferGeometry, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { leftNormal, type Point } from '@/contracts'
import {
  activeLevel,
  createProjectStore,
  defaultWallFinish,
  emptyProject,
  moduleContext,
  service,
} from '@/core'
import geometryModule from '@/geometry/module'
import { describeFlat, keepUnchanged } from './flat'
import { highlightLines } from './highlight'
import { MeshBuilder } from './mesh-builder'
import { columnGeometry, doorFrame, doorLeaf, hingeOf, openAngle, windowParts } from './openings'
import { signedArea } from './plane'
import { SKIRTING_HEIGHT, skirtingBoards, skirtingGeometry } from './skirting'
import { WALL_SLOTS, wallGeometry } from './walls'

beforeAll(() => geometryModule.setup(moduleContext))

const corner = (geometry: BufferGeometry, i: number) =>
  new Vector3().fromBufferAttribute(geometry.getAttribute('position'), i)

/** Volume enclosed by the triangles. Right only when the surface is closed and faces outwards. */
function volume(geometry: BufferGeometry) {
  let sum = 0
  for (let i = 0; i < geometry.getAttribute('position').count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => corner(geometry, i + j)) as [Vector3, Vector3, Vector3]
    sum += a.dot(b.cross(c)) / 6
  }
  return sum
}

/** Area in space and area of the UVs, per material slot. Equal when UVs are in metres. */
function areas(geometry: BufferGeometry): Record<number, { space: number; texture: number }> {
  const uv = geometry.getAttribute('uv')
  return Object.fromEntries(
    geometry.groups.map(({ start, count, materialIndex }) => {
      let [space, texture] = [0, 0]
      for (let i = start; i < start + count; i += 3) {
        const a = corner(geometry, i)
        space +=
          corner(geometry, i + 1)
            .sub(a)
            .cross(corner(geometry, i + 2).sub(a))
            .length() / 2
        const [u, v] = [uv.getX(i), uv.getY(i)]
        texture +=
          Math.abs(
            (uv.getX(i + 1) - u) * (uv.getY(i + 2) - v) -
              (uv.getY(i + 1) - v) * (uv.getX(i + 2) - u),
          ) / 2
      }
      return [materialIndex, { space, texture }]
    }),
  )
}

const expectTrueSize = (geometry: BufferGeometry) => {
  for (const { space, texture } of Object.values(areas(geometry))) {
    expect(texture).toBeCloseTo(space, 3)
  }
}

describe.each(Object.entries(samples))('meshes of %s', (_, create) => {
  const project = create()
  const level = activeLevel(project)
  const flat = () => describeFlat(level, project.defaults)

  it('has walls that are closed, face outwards and have UVs in metres', () => {
    for (const [id, { shape }] of Object.entries(flat().walls)) {
      const geometry = wallGeometry(shape)
      expectTrueSize(geometry)
      const solid = shape.blocks.reduce((sum, b) => sum + (b.end - b.start) * (b.top - b.bottom), 0)
      const open = shape.length * shape.height - solid
      const expected =
        Math.abs(signedArea(shape.outline)) * shape.height -
        open * (level.walls[id]?.thickness ?? 0)
      expect(volume(geometry) / (expected / 1e9)).toBeCloseTo(1, 2)
    }
  })

  it('has wall sides that face the right way', () => {
    for (const { shape } of Object.values(flat().walls)) {
      const geometry = wallGeometry(shape)
      const normals = geometry.getAttribute('normal')
      const left = leftNormal(...shape.ends)
      for (const { start, count, materialIndex } of geometry.groups) {
        if (materialIndex !== WALL_SLOTS.left && materialIndex !== WALL_SLOTS.right) continue
        const sign = materialIndex === WALL_SLOTS.left ? 1 : -1
        for (let i = start; i < start + count; i++) {
          expect(normals.getX(i) * left.x + normals.getZ(i) * left.y).toBeCloseTo(sign, 2)
        }
      }
    }
  })

  it('has floors facing up and ceilings facing down, as large as the room', () => {
    for (const room of Object.values(service('geometry').roomShapes(level))) {
      for (const [facing, sign] of [
        ['up', 1],
        ['down', -1],
      ] as const) {
        const builder = new MeshBuilder()
        builder.flat(0, room.outline, room.holes, 0, facing)
        const geometry = builder.build()
        const normals = geometry.getAttribute('normal')
        for (let i = 0; i < normals.count; i++) expect(normals.getY(i)).toBeCloseTo(sign)
        expect(areas(geometry)[0]!.space * 1e6).toBeCloseTo(room.area, -2)
        expectTrueSize(geometry)
      }
    }
  })

  it('has doors, windows and skirting boards without broken numbers', () => {
    const { openings, skirting } = flat()
    const geometries = [
      ...Object.values(openings).flatMap(({ spec }) =>
        spec.kind === 'door'
          ? [doorFrame(spec), ...Object.values(doorLeaf(spec))]
          : spec.kind === 'window'
            ? Object.values(windowParts(spec))
            : [],
      ),
      ...Object.values(skirting).map(({ boards }) => skirtingGeometry(boards)),
    ]
    for (const geometry of geometries) {
      expect(geometry.getAttribute('position').count).toBeGreaterThan(0)
      expect([...geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true)
      expectTrueSize(geometry)
    }
  })

  it('has lines round everything that can be selected', () => {
    const shown = flat()
    for (const [kind, ids] of [
      ['wall', level.walls],
      ['opening', level.openings],
      ['room', level.rooms],
      ['column', level.columns],
      ['item', level.items],
    ] as const) {
      for (const id of Object.keys(ids)) {
        const lines = highlightLines({ kind, id }, level, project.defaults, shown)
        expect(lines.length).toBeGreaterThan(5)
        expect(lines.flat().every(Number.isFinite)).toBe(true)
      }
    }
  })
})

describe('zones', () => {
  it('follow wall side coordinates from the left end, seen from each side', () => {
    const project = samples.rectangle()
    const level = activeLevel(project)
    // a-b runs down the plan from y 0 to 3000; its left side is the inside.
    const shape = service('geometry').wallShapes(level, project.defaults)['a-b']!
    const zone = { from: { x: 500, y: 0 }, to: { x: 1000, y: 1200 } }
    for (const [lists, expected] of [
      [
        [[zone], []],
        [2, 2.5],
      ],
      [
        [[], [zone]],
        [0.5, 1],
      ],
    ] as const) {
      const geometry = wallGeometry(shape, ...lists)
      const { start, count } = geometry.groups.find((g) => g.materialIndex === WALL_SLOTS.zones)!
      const z = Array.from({ length: count }, (_, i) => corner(geometry, start + i).z)
      expect(Math.min(...z)).toBeCloseTo(expected[0])
      expect(Math.max(...z)).toBeCloseTo(expected[1])
      expect(areas(geometry)[WALL_SLOTS.zones]!.space).toBeCloseTo(0.6)
      expect(volume(geometry)).toBeCloseTo(volume(wallGeometry(shape)))
    }
  })

  it('cut floors of any shape, and later ones cover earlier ones', () => {
    const builder = new MeshBuilder()
    const outline = [
      { x: 0, y: 0 },
      { x: 0, y: 4000 },
      { x: 4000, y: 0 },
    ]
    const list = [
      { from: { x: -100, y: -100 }, to: { x: 1000, y: 1000 } },
      { from: { x: 0, y: 0 }, to: { x: 500, y: 500 } },
    ]
    builder.flat(0, outline, [], 0, 'up', { zones: { slot: 1, list } })
    const result = areas(builder.build())
    expect(result[2]!.space).toBeCloseTo(0.25)
    expect(result[1]!.space).toBeCloseTo(0.75)
    expect(result[0]!.space).toBeCloseTo(7)
  })

  it('go round columns', () => {
    const size = { x: 300, y: 2000, z: 200 }
    const band = { from: { x: 0, y: 0 }, to: { x: 1000, y: 1000 } }
    const geometry = columnGeometry(size, [band])
    expect(volume(geometry)).toBeCloseTo(0.12)
    expect(areas(geometry)[1]!.space).toBeCloseTo(1)
  })
})

describe('the flat', () => {
  it('rebuilds only what an edit touches', () => {
    const project = samples['two-rooms']()
    const before = describeFlat(activeLevel(project), project.defaults)
    const level = structuredClone(activeLevel(project))
    level.openings.east!.width = 1500
    const after = keepUnchanged(before, describeFlat(level, project.defaults))
    const changed = (key: 'walls' | 'rooms' | 'openings' | 'gaps' | 'skirting') =>
      Object.keys(after[key]).filter((id) => after[key][id] !== before[key][id])
    expect(changed('walls')).toEqual(['d-e'])
    expect(changed('openings')).toEqual(['east'])
    expect([...changed('rooms'), ...changed('gaps'), ...changed('skirting')]).toEqual([])
  })

  it('covers the ceiling above a half-height wall', () => {
    const project = samples.awkward()
    const { walls, gaps } = describeFlat(activeLevel(project), project.defaults)
    expect(walls['t-u']).toMatchObject({ low: true })
    expect(gaps['wall:t-u']!.ceiling).toMatchObject({ height: 2600, roomId: 'north' })
  })

  it('has a floor in doorways, and a ceiling in one as high as the wall', () => {
    const project = samples.awkward()
    const { gaps } = describeFlat(activeLevel(project), project.defaults)
    expect(gaps['opening:first']!.floor).toBeDefined()
    expect(gaps['opening:first']!.ceiling).toBeUndefined()
    expect(gaps['opening:full']!.ceiling).toBeDefined()
    expect(gaps['opening:slanted']).toBeUndefined()
  })

  it('covers a low wall between rooms with different ceilings', () => {
    const project = samples['two-rooms']()
    const level = activeLevel(project)
    level.walls['f-g']!.height = 1000
    const gap = describeFlat(level, project.defaults).gaps['wall:f-g']!
    expect(gap.ceiling).toMatchObject({ height: 2600, roomId: 'living' })
    expect(gap.steps).toMatchObject([{ bottom: 2450, top: 2600, roomId: 'bedroom' }])
  })

  it('works without rooms and with an opening that is as long as its wall', () => {
    const project = emptyProject()
    const store = createProjectStore(project)
    store.edit('wall', (level) => {
      level.nodes = { a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } }
      const finish = { left: defaultWallFinish(), right: defaultWallFinish() }
      level.walls.ab = { from: 'a', to: 'b', thickness: 100, ...finish }
      level.openings.o = {
        wallId: 'ab',
        kind: 'door',
        offset: 0,
        width: 1000,
        height: 3000,
        sill: 0,
        parts: {},
      }
    })
    const level = activeLevel(store.getState().project)
    const { openings, walls } = describeFlat(level, project.defaults)
    expect(openings.o!.spec).toMatchObject({ width: 1000, top: 2600 })
    expect(() => wallGeometry(walls.ab!.shape)).not.toThrow()
  })
})

describe('skirting boards', () => {
  const room: Point[] = [
    { x: 0, y: 0 },
    { x: 0, y: 3000 },
    { x: 4000, y: 3000 },
    { x: 4000, y: 0 },
  ]
  it('are joined in corners and leave doorways free', () => {
    const gap: [Point, Point] = [
      { x: 1000, y: 3000 },
      { x: 2000, y: 3000 },
    ]
    const boards = skirtingBoards(room, [], [gap])
    expect(boards).toHaveLength(5)
    for (const { front } of boards) {
      for (const p of front) {
        expect(p.x).toBeGreaterThanOrEqual(12 - 1e-6)
        expect(p.y).toBeLessThanOrEqual(3000 - 12 + 1e-6)
      }
    }
    expect(boards.filter(({ closed }) => closed.includes(true))).toHaveLength(2)
  })
  it('go round the outside of a hole, whichever way its points run', () => {
    const hole = room.map(({ x, y }) => ({ x: 1000 + x / 4, y: 1000 + y / 4 }))
    for (const points of [hole, hole.toReversed()]) {
      const xs = skirtingBoards(room, [points], [])
        .slice(4)
        .flatMap(({ front }) => front.map((p) => p.x))
      expect(Math.min(...xs)).toBeCloseTo(1000 - 12)
      expect(Math.max(...xs)).toBeCloseTo(2000 + 12)
    }
    expect(SKIRTING_HEIGHT).toBeGreaterThan(0)
  })
})

describe('doors', () => {
  const spec = {
    kind: 'door' as const,
    swing: 'left-in' as const,
    width: 800,
    sill: 0,
    top: 2000,
    thickness: 120,
    room: { start: 400, end: 400, above: 600 },
    inside: { left: true, right: true },
  }
  it.each([
    ['left-in', 33, -1],
    ['left-out', 33, 1],
    ['right-in', 767, -1],
    ['right-out', 767, 1],
  ] as const)('%s turns at the right edge and to the right side', (swing, x, side) => {
    const hinge = hingeOf({ ...spec, swing })
    expect(hinge.x).toBe(x)
    expect(Math.sign(hinge.z)).toBe(side)
    // The end of the leaf, closed and open, in the axes of the opening (z to the right side).
    const end = (turn: number) => ({
      x: hinge.x + hinge.length * Math.cos(turn),
      z: hinge.z - hinge.length * Math.sin(turn),
    })
    expect(end(hinge.closed).x).toBeCloseTo(800 - x)
    expect(Math.sign(end(hinge.closed + hinge.sign * (Math.PI / 2)).z)).toBe(side)
    // Closed, the leaf lies inside the wall.
    const { leaf } = doorLeaf({ ...spec, swing })
    leaf.rotateY(hinge.closed).computeBoundingBox()
    const { min, max } = leaf.boundingBox!
    expect(min.z * 1000 + hinge.z).toBeGreaterThanOrEqual(-60.01)
    expect(max.z * 1000 + hinge.z).toBeLessThanOrEqual(60.01)
  })
  it('open less far when a wall is in the way', () => {
    const hinge = { x: 0, y: 0 }
    expect(openAngle(hinge, 0, 1, 800, [])).toBeCloseTo(Math.PI / 2)
    const wall = [
      { x: -100, y: -900 },
      { x: 300, y: -900 },
      { x: 300, y: -600 },
      { x: -100, y: -600 },
    ]
    expect(openAngle(hinge, 0, 1, 800, [wall])).toBeLessThan(Math.PI / 2)
  })
})
