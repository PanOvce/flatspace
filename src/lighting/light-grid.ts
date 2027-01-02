/**
 * Hands the calculated light to three.js as a grid of light probes. Every standard material reads
 * it, so no material has to be changed.
 *
 * The cells are fine enough for a wall to lie between two rooms: each cell belongs to the room on
 * its side of the wall's centre, so light never leaks through. The light itself changes slowly and
 * is only calculated on a coarse lattice per room, then blended to the fine cells.
 */
import {
  Box3,
  ClampToEdgeWrapping,
  Data3DTexture,
  HalfFloatType,
  Light,
  LinearFilter,
  RGBAFormat,
  Vector3,
} from 'three'
import { COEFFICIENTS, type Daylight, type LampLight, lightColumn, near } from './daylight'
import { inRoom, roomAt, type Space, type SpaceRoom } from './space'

const CELL = 0.1
const LATTICE = 0.4
const LAYER = 0.45
const MARGIN = 0.6
/**
 * Layers by which the grid reaches past the floor and the highest ceiling. three.js looks up the
 * light half a layer off a surface, in the direction of its bumps. Without this, bumps that face up
 * near a ceiling got the light from above the flat. Less than half, so the tops of walls do get it.
 */
const SPARE = 0.45
/** How far from the floor and ceiling the light is calculated at least. */
const CLEAR = 0.2
const MAX_CELLS = 150_000
/** Coefficients are packed in groups of four into this many blocks along the third axis. */
const BLOCKS = 7

/** What WebGLRenderer expects of a light probe grid; three.js has no class for filling one by hand. */
export class LightGrid extends Light {
  readonly isLightProbeGrid = true
  readonly boundingBox = new Box3()
  readonly resolution = new Vector3(1, 1, 1)
  texture: Data3DTexture | null = null

  constructor(readonly priority: number) {
    super(0xffffff, 1)
  }

  /** Makes the texture fit. The caller then fills it. Returns whether it is a new one. */
  private resize(nx: number, ny: number, nz: number): boolean {
    const depth = BLOCKS * (nz + 2)
    const old = this.texture
    this.resolution.set(nx, ny, nz)
    if (old?.image.width === nx && old.image.height === ny && old.image.depth === depth)
      return false
    old?.dispose()
    const texture = new Data3DTexture(new Uint16Array(nx * ny * depth * 4), nx, ny, depth)
    texture.format = RGBAFormat
    texture.type = HalfFloatType
    texture.minFilter = texture.magFilter = LinearFilter
    texture.wrapS = texture.wrapT = texture.wrapR = ClampToEdgeWrapping
    this.texture = texture
    return true
  }

  private finish(nx: number, ny: number, nz: number) {
    if (!this.texture) return
    const data = this.texture.image.data as unknown as Uint16Array
    // The first and last slice are repeated, so that blocks don't blend into each other.
    const slice = nx * ny * 4
    for (let block = 0; block < BLOCKS; block++) {
      const start = block * (nz + 2) * slice
      data.copyWithin(start, start + slice, start + 2 * slice)
      data.copyWithin(start + (nz + 1) * slice, start + nz * slice, start + (nz + 1) * slice)
    }
    this.texture.needsUpdate = true
  }

  /** The same light everywhere. */
  writeEven(light: Float32Array) {
    this.resize(1, 1, 1)
    const data = this.texture?.image.data as unknown as Uint16Array
    for (let k = 0; k < COEFFICIENTS; k++) {
      data[((k >> 2) * 3 + 1) * 4 + (k & 3)] = toHalf(light[k] as number)
    }
    this.finish(1, 1, 1)
  }

  /**
   * Blends the light of each room to its cells. `outdoors` is used for cells outside the flat.
   * With `rooms`, the other rooms and the cells outside stay as they are, if the size still fits.
   */
  write(
    map: CellMap,
    values: readonly Float32Array[],
    outdoors: Float32Array,
    rooms?: ReadonlySet<number>,
  ) {
    const { cell, nx, ny, nz, owner, lattices, latticeWidth } = map
    const some = this.resize(nx, ny, nz) ? undefined : rooms
    const data = this.texture?.image.data as unknown as Uint16Array
    const block = (nz + 2) * ny * nx * 4
    const N = COEFFICIENTS
    const step = ny * N
    // The lattice left and right of a cell, already blended for its row. Cells next to each other
    // mostly share it.
    const left = new Float32Array(step)
    const right = new Float32Array(step)
    for (let z = 0; z < nz; z++) {
      const gz = ((z + 0.5) * cell) / LATTICE
      const lz = Math.floor(gz)
      const fz = gz - lz
      let blendedRoom = -1
      let blendedAt = -1
      for (let x = 0; x < nx; x++) {
        const room = owner[z * nx + x] as number
        if (some && !some.has(room)) continue
        const from = values[room]
        const nodes = lattices[room]?.nodes
        const first = ((z + 1) * ny * nx + x) * 4
        if (!from || !nodes) {
          for (let k = 0; k < N; k++) {
            const value = toHalf(outdoors[k] as number)
            const to = first + (k >> 2) * block + (k & 3)
            for (let y = 0; y < ny; y++) data[to + y * nx * 4] = value
          }
          continue
        }
        const gx = ((x + 0.5) * cell) / LATTICE
        const lx = Math.floor(gx)
        const fx = gx - lx
        const key = lz * latticeWidth + lx
        if (blendedRoom !== room || blendedAt !== lx) {
          blendedRoom = room
          blendedAt = lx
          const a = (nodes[key] as number) * step
          const b = (nodes[key + 1] as number) * step
          const c = (nodes[key + latticeWidth] as number) * step
          const d = (nodes[key + latticeWidth + 1] as number) * step
          for (let k = 0; k < step; k++) {
            left[k] = (from[a + k] as number) * (1 - fz) + (from[c + k] as number) * fz
            right[k] = (from[b + k] as number) * (1 - fz) + (from[d + k] as number) * fz
          }
        }
        for (let y = 0; y < ny; y++) {
          const at = y * N
          const to = first + y * nx * 4
          for (let k = 0; k < N; k++) {
            data[to + (k >> 2) * block + (k & 3)] = toHalf(
              (left[at + k] as number) * (1 - fx) + (right[at + k] as number) * fx,
            )
          }
        }
      }
    }
    this.finish(nx, ny, nz)
  }

  override dispose() {
    this.texture?.dispose()
    this.texture = null
  }
}

type Lattice = { room: number; nodes: Int32Array; spots: [x: number, z: number][] }

/** The cells of a flat and whom they belong to. Depends only on walls and rooms. */
export type CellMap = {
  min: [number, number, number]
  cell: number
  layer: number
  nx: number
  ny: number
  nz: number
  /** Room index, or -1 for outside, at `z * nx + x`. */
  owner: Int16Array
  lattices: Lattice[]
  latticeWidth: number
}

/** The nearest point inside a room, a little away from its walls. */
function moveInside(room: SpaceRoom, x: number, z: number): [number, number] {
  let best: [number, number] = [x, z]
  let nearest = Infinity
  const inset = 0.06
  for (const ring of room.rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i] as { x: number; z: number }
      const b = ring[(i + 1) % ring.length] as { x: number; z: number }
      const ex = b.x - a.x
      const ez = b.z - a.z
      const length = Math.hypot(ex, ez)
      if (length < 1e-6) continue
      const t = ((x - a.x) * ex + (z - a.z) * ez) / (length * length)
      // Away from the corners too, where a shifted point could end up in the next wall.
      const keep = Math.min(0.5, inset / length)
      const s = Math.min(1 - keep, Math.max(keep, t))
      const px = a.x + ex * s
      const pz = a.z + ez * s
      const distance = Math.hypot(x - px, z - pz)
      if (distance >= nearest) continue
      for (const side of [1, -1]) {
        const qx = px + (side * inset * ez) / length
        const qz = pz - (side * inset * ex) / length
        if (!inRoom(room, { x: qx, z: qz })) continue
        nearest = distance
        best = [qx, qz]
      }
    }
  }
  return best
}

/** `maxTextureSize` limits how fine the cells can be in a large flat. */
export function mapCells(space: Space, maxTextureSize = 2048): CellMap | null {
  if (!space.rooms.length) return null
  const points = [
    ...space.rooms.flatMap((room) => room.rings.flat()),
    ...space.barriers.flatMap((wall) => [wall.from, wall.to]),
  ]
  const xs = points.map((p) => p.x)
  const zs = points.map((p) => p.z)
  const minX = Math.min(...xs) - MARGIN
  const minZ = Math.min(...zs) - MARGIN
  const width = Math.max(...xs) + MARGIN - minX
  const depth = Math.max(...zs) + MARGIN - minZ
  const ny = Math.max(2, Math.round(space.height / LAYER))
  const maxNz = Math.floor(maxTextureSize / BLOCKS) - 2
  const cell = Math.max(CELL, Math.sqrt((width * depth * ny) / MAX_CELLS), depth / maxNz)
  const nx = Math.ceil(width / cell)
  const nz = Math.min(maxNz, Math.ceil(depth / cell))

  const owner = new Int16Array(nx * nz)
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      owner[z * nx + x] = roomAt(space.rooms, {
        x: minX + (x + 0.5) * cell,
        z: minZ + (z + 0.5) * cell,
      })
    }
  }
  // A cell inside a wall belongs to the room on its side of the centre line.
  const nearestWall = new Float32Array(nx * nz).fill(Infinity)
  for (const wall of space.barriers) {
    const reach = wall.half + cell
    const clampIndex = (value: number, count: number) => Math.min(count - 1, Math.max(0, value))
    const range = (a: number, b: number, min: number, count: number) => [
      clampIndex(Math.floor((Math.min(a, b) - reach - min) / cell), count),
      clampIndex(Math.ceil((Math.max(a, b) + reach - min) / cell), count),
    ]
    const [x0 = 0, x1 = 0] = range(wall.from.x, wall.to.x, minX, nx)
    const [z0 = 0, z1 = 0] = range(wall.from.z, wall.to.z, minZ, nz)
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const index = z * nx + x
        if ((owner[index] as number) >= 0) continue
        const px = minX + (x + 0.5) * cell - wall.from.x
        const pz = minZ + (z + 0.5) * cell - wall.from.z
        const across = px * wall.left.x + pz * wall.left.z
        const s = px * wall.along.x + pz * wall.along.z
        const beyond = Math.max(0, -s, s - wall.length)
        // Cells just beyond a thin wall's end still are part of the corner.
        if (Math.abs(across) > wall.half + 0.001 || beyond > wall.half) continue
        const distance = Math.hypot(across, beyond * 2)
        if (distance >= (nearestWall[index] as number)) continue
        nearestWall[index] = distance
        // Kept below -1 until all walls are done, because rooms are told apart by >= 0 above.
        const room = across >= 0 ? wall.leftRoom : wall.rightRoom
        owner[index] = -2 - room - 1
      }
    }
  }
  for (let i = 0; i < owner.length; i++) {
    const value = owner[i] as number
    if (value < -1) owner[i] = -value - 3
  }

  const latticeWidth = Math.floor((nx * cell) / LATTICE) + 2
  const latticeDepth = Math.floor((nz * cell) / LATTICE) + 2
  const lattices = space.rooms.map(
    (_, room): Lattice => ({
      room,
      nodes: new Int32Array(latticeWidth * latticeDepth).fill(-1),
      spots: [],
    }),
  )
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      const lattice = lattices[owner[z * nx + x] as number]
      if (!lattice) continue
      const lx = Math.floor(((x + 0.5) * cell) / LATTICE)
      const lz = Math.floor(((z + 0.5) * cell) / LATTICE)
      for (const [i, j] of [
        [lx, lz],
        [lx + 1, lz],
        [lx, lz + 1],
        [lx + 1, lz + 1],
      ] as const) {
        const key = j * latticeWidth + i
        if (lattice.nodes[key] !== -1) continue
        lattice.nodes[key] = lattice.spots.length
        const room = space.rooms[lattice.room] as SpaceRoom
        const spot: [number, number] = [minX + i * LATTICE, minZ + j * LATTICE]
        lattice.spots.push(
          inRoom(room, { x: spot[0], z: spot[1] }) ? spot : moveInside(room, ...spot),
        )
      }
    }
  }
  const layer = space.height / (ny - 2 * SPARE)
  return {
    min: [minX, -SPARE * layer, minZ],
    cell,
    layer,
    nx,
    ny,
    nz,
    owner,
    lattices,
    latticeWidth,
  }
}

const heightsOf = ({ min, ny, layer }: CellMap) => {
  const top = (ny - 2 * SPARE) * layer
  return Array.from({ length: ny }, (_, y) =>
    Math.max(CLEAR, Math.min(top - CLEAR, min[1] + (y + 0.5) * layer)),
  )
}

function boxOf(spots: Lattice['spots']) {
  const box = { from: { x: Infinity, z: Infinity }, to: { x: -Infinity, z: -Infinity } }
  for (const [x, z] of spots) {
    box.from.x = Math.min(box.from.x, x)
    box.from.z = Math.min(box.from.z, z)
    box.to.x = Math.max(box.to.x, x)
    box.to.z = Math.max(box.to.z, z)
  }
  return box
}

/** The light on the lattice of each room: for every spot, all heights. */
export function fillLattices(map: CellMap, light: Daylight): Float32Array[] {
  const heights = heightsOf(map)
  const step = heights.length * COEFFICIENTS
  return map.lattices.map(({ room, spots }) => {
    const result = new Float32Array(spots.length * step)
    const mine = near(light, boxOf(spots))
    spots.forEach(([x, z], i) => {
      lightColumn(mine, room, x, z, heights, result, i * step)
    })
    return result
  })
}

/**
 * Takes lamps away again that three.js draws itself. Returns the values for `write`, which share
 * the rooms that no such lamp reaches, and the rooms that one does reach.
 */
export function withoutLamps(
  map: CellMap,
  values: readonly Float32Array[],
  lamps: readonly LampLight[],
): { values: Float32Array[]; rooms: Set<number> } {
  const heights = heightsOf(map)
  const step = heights.length * COEFFICIENTS
  const rooms = new Set<number>()
  const result = map.lattices.map(({ room, spots }) => {
    const all = values[room] as Float32Array
    let copy: Float32Array | undefined
    for (const lamp of lamps) {
      spots.forEach(([x, z], i) => {
        if (!lamp.reaches(x, z)) return
        copy ??= all.slice()
        if (lamp.add(x, z, heights, copy, i * step, -1)) rooms.add(room)
      })
    }
    return copy && rooms.has(room) ? copy : all
  })
  return { values: result, rooms }
}

const bits = new Uint32Array(1)
const float = new Float32Array(bits.buffer)
/** The same as `DataUtils.toHalfFloat` within its range, several times faster. */
export function toHalf(value: number): number {
  float[0] = value
  const all = bits[0] as number
  const sign = (all >>> 16) & 0x8000
  const exponent = ((all >>> 23) & 0xff) - 127
  // Too small to matter: below 0.00006.
  if (exponent < -14) return sign
  if (exponent > 15) return sign | 0x7bff
  return sign | ((exponent + 15) << 10) | ((all >>> 13) & 0x3ff)
}
