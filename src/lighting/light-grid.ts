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
  DataUtils,
  HalfFloatType,
  Light,
  LinearFilter,
  RGBAFormat,
  Vector3,
} from 'three'
import { COEFFICIENTS, type Daylight, lightAt } from './daylight'
import { inRoom, roomAt, type Space, type SpaceRoom } from './space'

const CELL = 0.1
const LATTICE = 0.4
const LAYER = 0.45
const MARGIN = 0.6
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

  /** `data` has the coefficients of cell (x, y, z) at `(z * ny + y) * nx + x`. */
  write(nx: number, ny: number, nz: number, cells: Float32Array) {
    const depth = BLOCKS * (nz + 2)
    let texture = this.texture
    if (
      texture?.image.width !== nx ||
      texture.image.height !== ny ||
      texture.image.depth !== depth
    ) {
      texture?.dispose()
      texture = new Data3DTexture(new Uint16Array(nx * ny * depth * 4), nx, ny, depth)
      texture.format = RGBAFormat
      texture.type = HalfFloatType
      texture.minFilter = texture.magFilter = LinearFilter
      texture.wrapS = texture.wrapT = texture.wrapR = ClampToEdgeWrapping
      this.texture = texture
    }
    const data = texture.image.data as unknown as Uint16Array
    const layer = nx * ny
    for (let block = 0; block < BLOCKS; block++) {
      for (let slice = 0; slice < nz + 2; slice++) {
        // The first and last slice are repeated, so that blocks don't blend into each other.
        const z = Math.min(nz - 1, Math.max(0, slice - 1))
        let to = (block * (nz + 2) + slice) * layer * 4
        let from = z * layer * COEFFICIENTS + block * 4
        for (let i = 0; i < layer; i++) {
          for (let c = 0; c < 4; c++) {
            const value = block * 4 + c < COEFFICIENTS ? (cells[from + c] as number) : 0
            data[to + c] = DataUtils.toHalfFloat(value)
          }
          to += 4
          from += COEFFICIENTS
        }
      }
    }
    this.resolution.set(nx, ny, nz)
    texture.needsUpdate = true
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
  return {
    min: [minX, 0, minZ],
    cell,
    layer: space.height / ny,
    nx,
    ny,
    nz,
    owner,
    lattices,
    latticeWidth,
  }
}

/** Coefficients of every cell. `outdoors` is used for cells outside the flat. */
export function fillCells(
  map: CellMap,
  space: Space,
  light: Daylight,
  outdoors: Float32Array,
): Float32Array {
  const { cell, layer, nx, ny, nz, owner, lattices, latticeWidth } = map
  const N = COEFFICIENTS
  const values = lattices.map(({ room, spots }) => {
    const result = new Float32Array(spots.length * ny * N)
    spots.forEach(([x, z], i) => {
      for (let y = 0; y < ny; y++) {
        const spot = { x, y: (y + 0.5) * layer, z }
        lightAt(space, light, room, spot, result, (i * ny + y) * N)
      }
    })
    return result
  })
  const cells = new Float32Array(nx * ny * nz * N)
  for (let z = 0; z < nz; z++) {
    const gz = ((z + 0.5) * cell) / LATTICE
    const lz = Math.floor(gz)
    const fz = gz - lz
    for (let x = 0; x < nx; x++) {
      const room = owner[z * nx + x] as number
      const from = values[room]
      const nodes = lattices[room]?.nodes
      const gx = ((x + 0.5) * cell) / LATTICE
      const lx = Math.floor(gx)
      const fx = gx - lx
      const key = lz * latticeWidth + lx
      for (let y = 0; y < ny; y++) {
        const to = ((z * ny + y) * nx + x) * N
        if (!from || !nodes) {
          cells.set(outdoors, to)
          continue
        }
        const a = ((nodes[key] as number) * ny + y) * N
        const b = ((nodes[key + 1] as number) * ny + y) * N
        const c = ((nodes[key + latticeWidth] as number) * ny + y) * N
        const d = ((nodes[key + latticeWidth + 1] as number) * ny + y) * N
        for (let k = 0; k < N; k++) {
          cells[to + k] =
            ((from[a + k] as number) * (1 - fx) + (from[b + k] as number) * fx) * (1 - fz) +
            ((from[c + k] as number) * (1 - fx) + (from[d + k] as number) * fx) * fz
        }
      }
    }
  }
  return cells
}
