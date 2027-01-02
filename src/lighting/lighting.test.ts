import { samples } from '@fixtures'
import {
  Box3,
  DataUtils,
  DirectionalLight,
  DoubleSide,
  type Mesh,
  MeshBasicMaterial,
  Raycaster,
  Mesh as ThreeMesh,
  Vector3,
} from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Level, Project } from '@/contracts'
import { activeLevel, moduleContext, service } from '@/core'
import geometryModule from '@/geometry/module'
import { casterGeometry } from './casters'
import { brightness, COEFFICIENTS, daylight, lightColumn } from './daylight'
import { surroundings } from './environment'
import { collectLamps, type Lamp, nearestLamps } from './lamps'
import { fillLattices, mapCells, toHalf, withoutLamps } from './light-grid'
import { isSoftwareRenderer, pictureSize } from './settings'
import { buildSpace, roomAt, Sight, type Space, sees } from './space'
import { type Rgb, sunState } from './sun'
import { shadowArea } from './sun-light'
import { toneMap } from './tone'

beforeAll(() => geometryModule.setup(moduleContext))

const spaceOf = (project: Project, openDoors = {}) =>
  buildSpace(activeLevel(project), project.defaults, service('geometry'), openDoors)

const UP: Rgb = [0, 1, 0]
/** Brightness of something lying at a spot, above the base light. */
function at(project: Project, x: number, z: number, lamps: Lamp[] = [], openDoors = {}, y = 0.8) {
  const space = spaceOf(project, openDoors)
  const out = new Float32Array(COEFFICIENTS)
  const light = daylight(space, sunState(project), lamps)
  lightColumn(light, roomAt(space.rooms, { x, z }), x, z, [y], out, 0)
  return brightness(out, 0, UP)[1]
}
const edited = (create: () => Project, change: (level: Level, project: Project) => void) => {
  const project = structuredClone(create())
  change(activeLevel(project), project)
  return project
}
const lamp = (id: string, x: number, z: number): Lamp => ({
  id,
  position: { x, y: 2, z },
  power: [3, 3, 3],
  body: 0.1,
})

describe('sun', () => {
  const look = (elevation: number, strength = 1) =>
    sunState({ sun: { elevation, direction: 180, strength }, northAngle: 0 })
  it('is warm when low and gone at night, but never leaves the flat black', () => {
    const [low, high, night] = [look(5), look(60), look(-20)]
    expect(low.direct[2] / low.direct[0]).toBeLessThan(high.direct[2] / high.direct[0])
    expect(night.direct).toEqual([0, 0, 0])
    expect(night.sky).toBeLessThan(0.05)
    expect(night.base).toBeGreaterThan(0.05)
  })
  it('looks as it always did while the sun is up', () => {
    // Saved projects must not change. These numbers are from before there was an evening.
    for (const [elevation, direct, sky, base] of [
      [0, [0.09945, 0.05768, 0.02984], 0.24899, 0.1996],
      [4, [1.69067, 0.9919, 0.52228], 0.45915, 0.28366],
      [10, [2.9, 1.79179, 1.01639], 0.78101, 0.4124],
      [40, [2.9, 2.52216, 1.99022], 1.0, 0.5],
      [70, [2.9, 2.552, 2.03], 1.0, 0.5],
    ] as [number, number[], number, number][]) {
      const state = look(elevation)
      state.direct.forEach((value, i) => void expect(value).toBeCloseTo(direct[i] ?? 0, 4))
      expect(state.sky).toBeCloseTo(sky, 4)
      expect(state.base).toBeCloseTo(base, 4)
      expect([state.glow, state.dark, ...state.moon]).toEqual([0, 0, 0, 0, 0])
      expect(state.skyLight[1]).toBe(state.sky)
    }
  })
  it('goes over into evening and night without jumps', () => {
    let last = look(3)
    for (let elevation = 3; elevation > -20; elevation -= 0.1) {
      const now = look(elevation)
      for (const key of ['direct', 'skyLight', 'moon'] as const) {
        now[key].forEach(
          (value, i) => void expect(Math.abs(value - (last[key][i] ?? 0))).toBeLessThan(0.1),
        )
      }
      expect(Math.abs(now.base - last.base)).toBeLessThan(0.02)
      last = now
    }
  })
  it('glows orange after sunset, and is blue and without sun at night', () => {
    const [evening, night] = [look(-2.5), look(-20)]
    expect(evening.glow).toBe(1)
    expect(evening.skyLight[0]).toBeGreaterThan(1.5 * evening.skyLight[2])
    // The light still comes in from above the horizon.
    expect(evening.vector[1]).toBeGreaterThan(0)
    expect([night.glow, night.dark]).toEqual([0, 1])
    expect(night.moon[2]).toBeGreaterThan(night.moon[0])
  })
  it('strength changes the sun but not the sky', () => {
    expect(look(40, 2).direct[0]).toBeCloseTo(2 * look(40).direct[0])
    expect(look(40, 0).sky).toBe(look(40).sky)
  })
  it('has a shadow area that holds the whole flat, from any side', () => {
    const box = new Box3(new Vector3(-1, 0, 2), new Vector3(9, 3, 8))
    for (const [x, y, z] of [
      [0.5, 0.6, 0.6],
      [-1, 0.05, 0],
      [0, 1, 0],
    ] as const) {
      const light = new DirectionalLight()
      light.target.position.copy(box.getCenter(new Vector3()))
      light.position.set(x, y, z).normalize().multiplyScalar(20).add(light.target.position)
      const area = shadowArea(light, box)
      expect(area.near).toBeGreaterThan(0)
      expect(area.right - area.left).toBeLessThan(13)
      for (const p of [box.min, box.max, light.target.position]) {
        const q = p.clone().applyMatrix4(light.shadow.camera.matrixWorldInverse)
        expect(q.x).toBeGreaterThanOrEqual(area.left - 1e-6)
        expect(q.x).toBeLessThanOrEqual(area.right + 1e-6)
        expect(q.y).toBeGreaterThanOrEqual(area.bottom - 1e-6)
        expect(q.y).toBeLessThanOrEqual(area.top + 1e-6)
      }
    }
  })
})

describe('daylight', () => {
  const two = samples['two-rooms']
  it('is bright near a window, dimmer away from it, and dimmest without one', () => {
    // The south window is at x 1.5 to 3.9, z 6.
    const near = at(two(), 2.7, 5)
    const far = at(two(), 1, 0.7)
    expect(near).toBeGreaterThan(far * 1.3)
    const closed = edited(two, (level) => {
      level.openings = {}
    })
    expect(at(closed, 2.7, 5)).toBe(0)
  })
  it('follows a window that is added, moved or removed', () => {
    const before = at(two(), 2.7, 5)
    const moved = edited(two, (level) => {
      if (level.openings.south) level.openings.south.offset = 4300
    })
    const added = edited(two, (level) => {
      const { south } = level.openings
      if (south) level.openings.extra = { ...south, offset: 4300 }
    })
    expect(at(moved, 2.7, 5)).toBeLessThan(before)
    expect(at(moved, 5.5, 5)).toBeGreaterThan(at(two(), 5.5, 5))
    expect(at(added, 2.7, 5)).toBeGreaterThan(before)
  })
  it('reaches the next room only through an open door', () => {
    const dark = edited(two, (level) => {
      delete level.openings.east
    })
    expect(at(dark, 5, 1.5)).toBe(0)
    const open = at(dark, 5, 1.5, [], { inner: true })
    expect(open).toBeGreaterThan(0.01)
    expect(open).toBeLessThan(at(dark, 2.7, 5))
  })
  it('of a lamp stays in its room', () => {
    const night = edited(two, (_, project) => {
      project.sun.elevation = -30
    })
    const lamps = [lamp('a', 5, 1.5)]
    expect(at(night, 5, 1.5, lamps)).toBeGreaterThan(at(night, 5, 1.5) + 0.3)
    expect(at(night, 5, 3.6, lamps)).toBeCloseTo(at(night, 5, 3.6), 5)
  })
  it('shows paint at about its own brightness in a room with windows', () => {
    const project = two()
    const total = at(project, 2, 4) + sunState(project).base
    expect(total).toBeGreaterThan(0.75)
    expect(total).toBeLessThan(1.35)
  })
})

describe('tone', () => {
  it('leaves paint as it is, keeps order and never clips', () => {
    expect(toneMap([0.7, 0.3, 0.1])).toEqual([0.7, 0.3, 0.1])
    let last = 0
    for (let v = 0; v < 20; v += 0.05) {
      const [r, g, b] = toneMap([v, v * 0.5, v * 0.2])
      expect(r).toBeGreaterThanOrEqual(last)
      expect(r).toBeLessThan(1)
      expect(g).toBeGreaterThanOrEqual(b)
      last = r
    }
  })
  it('has surroundings of average brightness 1', () => {
    const data = surroundings()
    let sum = 0
    let weights = 0
    for (let i = 0; i < data.length; i += 4) {
      const weight = Math.cos(((Math.floor(i / 4 / 64) + 0.5) / 32 - 0.5) * Math.PI)
      sum += (data[i] as number) * weight
      weights += weight
    }
    expect(sum / weights).toBeCloseTo(1, 4)
  })
  it('limits the picture size and keeps its shape', () => {
    expect(pictureSize(800, 600, 1e6)).toEqual([800, 600])
    const [w, h] = pictureSize(3840, 2160, 1e6)
    expect(w * h).toBeLessThan(1.01e6)
    expect(w / h).toBeCloseTo(16 / 9, 2)
  })
})

describe('lamps', () => {
  const type = {
    size: { x: 400, y: 300, z: 400 },
    light: { position: { x: 0, y: 150, z: 100 }, color: '#ffddaa', lumens: 800 },
  }
  const item = {
    source: { kind: 'catalogue' as const, typeId: 'lamp' },
    position: { x: 1000, y: 2000, z: 3000 },
    size: { x: 400, y: 600, z: 400 },
    rotationY: 90,
    parts: {},
  }
  it('are found where the item puts them, unless switched off', () => {
    const items = {
      on: item,
      off: { ...item, lightOn: false },
      other: { ...item, source: { kind: 'catalogue' as const, typeId: 'box' } },
    }
    const lamps = collectLamps(items, (id) => (id === 'lamp' ? type : undefined))
    expect(lamps.map(({ id }) => id)).toEqual(['on'])
    // Front is +z; a quarter turn makes it +x. Twice the height moves the light up.
    expect(lamps[0]?.position.x).toBeCloseTo(1.1)
    expect(lamps[0]?.position.y).toBeCloseTo(2.3)
    expect(lamps[0]?.position.z).toBeCloseTo(3)
  })
  it('choose the nearest, prefer visible ones and don’t flicker', () => {
    const space = spaceOf(samples['two-rooms']())
    const camera = { x: 5, y: 1.6, z: 3.4 }
    const behindWall = lamp('behind', 5, 2)
    const seen = lamp('seen', 2, 5)
    expect(nearestLamps([behindWall, seen], camera, space, 1)[0]?.id).toBe('seen')
    const a = lamp('a', 2, 5)
    const b = lamp('b', 2.2, 5)
    expect(nearestLamps([a, b], camera, space, 1)[0]?.id).toBe('b')
    expect(nearestLamps([a, b], camera, space, 1, new Set(['a']))[0]?.id).toBe('a')
  })
})

describe.each(Object.entries(samples))('sample %s', (_, create) => {
  const project = create()
  const level = activeLevel(project)
  let space: Space
  beforeAll(() => {
    space = spaceOf(project)
  })

  it('gives every cell in a room that room, and never mixes rooms', () => {
    const map = mapCells(space)
    if (!map) throw new Error('No cells')
    for (let z = 0; z < map.nz; z++) {
      for (let x = 0; x < map.nx; x++) {
        const p = { x: map.min[0] + (x + 0.5) * map.cell, z: map.min[2] + (z + 0.5) * map.cell }
        const room = roomAt(space.rooms, p)
        if (room >= 0) expect(map.owner[z * map.nx + x]).toBe(room)
      }
    }
    expect(map.nx * map.ny * map.nz).toBeLessThan(200_000)
    for (const { spots, room } of map.lattices) {
      expect(spots.length).toBeGreaterThan(0)
      for (const [x, z] of spots) expect(roomAt([space.rooms[room]!], { x, z })).toBe(0)
    }
    const values = fillLattices(map, daylight(space, sunState(project)))
    expect(values.every((room) => room.every(Number.isFinite))).toBe(true)
  })

  it('looks the same from many places at once as from one', () => {
    const heights = [0.2, 1, 1.9, 2.5]
    const seen = new Uint8Array(heights.length)
    const [sizeX, sizeZ] = [0, 1].map((axis) =>
      Math.max(...space.barriers.map(({ from, to }) => (axis ? to.z + from.z : to.x + from.x) / 2)),
    ) as [number, number]
    const spot = (i: number) => ({ x: ((i * 0.7549) % 1) * sizeX, z: ((i * 0.5698) % 1) * sizeZ })
    for (let i = 1; i < 12; i++) {
      const target = { ...spot(i), y: (i % 5) / 2 }
      const reach = 3
      const sight = new Sight(space, target, reach)
      for (let k = 1; k < 80; k++) {
        const { x, z } = spot(k * 7 + i)
        if (Math.hypot(x - target.x, z - target.z) > reach) continue
        sight.column(x, z, heights, seen)
        expect([...seen].map(Boolean)).toEqual(heights.map((y) => sees(space, { x, y, z }, target)))
      }
    }
  })

  it('takes a drawn lamp away as if it was never there', () => {
    const map = mapCells(space)
    if (!map) throw new Error('No cells')
    const [x = 0, z = 0] = map.lattices[0]?.spots[0] ?? []
    const mine = lamp('mine', x, z)
    const sun = sunState(project)
    const light = daylight(space, sun, [mine, lamp('other', x + 1, z + 1)])
    const { values, rooms } = withoutLamps(map, fillLattices(map, light), light.lamps.slice(0, 1))
    const expected = fillLattices(map, { ...light, lamps: light.lamps.slice(1) })
    expect(rooms.has(0)).toBe(true)
    values.forEach((room, r) => {
      room.forEach((value, i) => {
        if (Math.abs(value - (expected[r]?.[i] ?? 0)) > 1e-4) expect(value).toBe(expected[r]?.[i])
      })
    })
  })

  it('has shadows that keep the sun out, except through openings', () => {
    const mesh: Mesh = new ThreeMesh(
      casterGeometry(level, project.defaults, service('geometry'), {}),
      new MeshBasicMaterial({ side: DoubleSide }),
    )
    const ray = new Raycaster()
    let lit = 0
    let leaks = 0
    for (const direction of [20, 110, 200, 290]) {
      const sun = sunState({ sun: { elevation: 35, direction, strength: 1 }, northAngle: 0 })
      const towards = new Vector3(...sun.vector)
      for (const room of space.rooms) {
        const [xs, zs] = [room.rings[0]!.map((p) => p.x), room.rings[0]!.map((p) => p.z)]
        for (let i = 0; i < 120; i++) {
          const x = Math.min(...xs) + ((i * 0.7549) % 1) * (Math.max(...xs) - Math.min(...xs))
          const z = Math.min(...zs) + ((i * 0.5698) % 1) * (Math.max(...zs) - Math.min(...zs))
          if (space.rooms[roomAt(space.rooms, { x, z })] !== room) continue
          const p = { x, y: 0.3, z }
          ray.set(new Vector3(p.x, p.y, p.z), towards)
          const free = ray.intersectObject(mesh).length === 0
          // Only the other way round may differ: thick walls also shade the sides of an opening.
          const t = (room.height - p.y) / towards.y
          const q = { x: x + towards.x * t, y: room.height, z: z + towards.z * t }
          const expected = sees(space, p, q) && roomAt(space.rooms, q) < 0
          if (free) lit++
          if (free && !expected) leaks++
        }
      }
    }
    expect(leaks).toBe(0)
    const windows = Object.values(level.openings).some(({ kind }) => kind === 'window')
    expect(lit > 0).toBe(windows)
  })
})

it('packs numbers like three.js', () => {
  for (const value of [0, 1, -1, 0.3333, -0.0127, 42.7, 65504, 6.2e-5, -3000.5]) {
    expect(toHalf(value)).toBe(DataUtils.toHalfFloat(value))
  }
})

describe('the graphics card', () => {
  it.each([
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', true],
    ['llvmpipe (LLVM 17.0.6, 256 bits)', true],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)', true],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', false],
    ['Apple GPU', false],
  ])('%s is missing: %s', (name, missing) => {
    const gl = { getExtension: () => null, getParameter: () => name }
    expect(isSoftwareRenderer(gl as unknown as WebGLRenderingContext)).toBe(missing)
  })
})
