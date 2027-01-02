/**
 * Building blocks for furniture that should look real from close by, in metres: boards with slightly
 * round edges, stuffed cushions with seams, and soft shade where pieces are close together.
 * Collect the pieces of every part and hand them to `assemble`.
 */
import {
  Box3,
  BoxGeometry,
  type BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { seeded } from './random'
import { merge, projectUv } from './shapes'
import type { Shapes } from './starter-type'

/** Centre of the footprint, and the height of the lower edge. */
export type At = [x: number, y: number, z: number]
type Axis = 0 | 1 | 2

export type Piece = {
  shape: BufferGeometry
  /** The axis that wood grain follows. */
  grain?: Axis
  /** How far its round edges are from the corners of its box. It casts less shade there. */
  round?: number
  /** Too thin to shade anything. */
  thin?: boolean
  /** Light at every point, from 0 to 1, where a piece shades itself. */
  own?: Float32Array
  /** Moves the texture, so that pieces don't look cut from the same spot. */
  shift?: number
}

const longest = (w: number, h: number, d: number) => [w, h, d].indexOf(Math.max(w, h, d)) as Axis

/** A board. Real edges are never quite sharp, which is why they catch the light. */
export function panel(
  w: number,
  h: number,
  d: number,
  [x, y, z]: At,
  more: { round?: number; shift?: number; grain?: Axis } = {},
): Piece {
  const r = Math.min(more.round ?? 0.0018, w / 4, h / 4, d / 4)
  const shape = new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y + h / 2, z)
  return { grain: longest(w, h, d), ...more, shape, round: r }
}

/** A flat panel in a frame. Has extra points near its edges, for the shade of the frame. */
export function inlay(w: number, h: number, d: number, [x, y, z]: At): Piece {
  const shape = new BoxGeometry(w, h, d, 8, 8, 1)
  const position = shape.getAttribute('position')
  // Within 5 cm of the edge, unless the panel is smaller than that.
  const near = (at: number, size: number) => {
    const t = Math.abs(at) / (size / 2)
    const reach = Math.min(0.1, size / 2)
    const points = [0, 0.5, 1 - reach / size, 1 - reach / size / 4, 1]
    return (Math.sign(at) * (points[Math.round(t * 4)] as number) * size) / 2
  }
  for (let i = 0; i < position.count; i++) {
    position.setX(i, near(position.getX(i), w))
    position.setY(i, near(position.getY(i), h))
  }
  return { shape: shape.translate(x, y + h / 2, z), grain: longest(w, h, d) }
}

/** A round bar along an axis, by its middle. Thinner at one end if `end` is given. */
export function bar(length: number, radius: number, axis: Axis, at: At, end = radius): Piece {
  const shape = new CylinderGeometry(radius, end, length, 16)
  if (axis === 0) shape.rotateZ(Math.PI / 2)
  if (axis === 2) shape.rotateX(Math.PI / 2)
  return { shape: shape.translate(...at), grain: axis, thin: true }
}

/** The cord in a seam, around a lying rectangle with round corners. */
export function piping(w: number, d: number, [x, y, z]: At, round: number, thick: number): Piece {
  const r = Math.min(round, w / 2.2, d / 2.2)
  const points: Vector3[] = []
  for (const [sx, sz, from] of [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ] as const) {
    for (const step of [0, 0.25, 0.5, 0.75, 1]) {
      const angle = ((from + step) * Math.PI) / 2
      points.push(
        new Vector3(
          x + sx * (w / 2 - r) + Math.cos(angle) * r,
          y,
          z + sz * (d / 2 - r) + Math.sin(angle) * r,
        ),
      )
    }
  }
  // Straight from point to point: a smooth curve would swing out beyond the corners.
  const path = new CatmullRomCurve3(points, true, 'catmullrom', 0)
  return { shape: new TubeGeometry(path, 48, thick, 5, true), thin: true }
}

export type Filling = {
  /** How far the edges are rounded. */
  round: number
  /** How much the filling pushes out the middle of each side. */
  bulge?: At
  /** Depth of the folds that run in from the seams. */
  folds?: number
  /** Height of long soft creases all over, as in a duvet. */
  creases?: number
  /** Leans backwards, in radians. */
  lean?: number
  seed?: number
  /** Pieces across, up and deep, without the round edges. */
  detail?: At
  /** Steps in a round edge, from the flat side to the corner. */
  steps?: number
}

/** Where the points are along one axis: evenly on the flat part, and by angle in the edges. */
function stops(half: number, r: number, count: number, steps: number): number[] {
  const edge = Array.from(
    { length: steps },
    (_, i) => half - r + r * Math.tan((((i + 1) / steps) * Math.PI) / 4),
  )
  const flat = Array.from({ length: count + 1 }, (_, i) => (half - r) * ((2 * i) / count - 1))
  return [...edge.map((at) => -at).reverse(), ...flat, ...edge]
}

/**
 * A cushion filled with something soft, exactly as large as asked for. The filling pushes out the
 * middle, the seams hold the edges back, and small folds start there.
 */
export function stuffed(
  w: number,
  h: number,
  d: number,
  [x, y, z]: At,
  {
    round,
    bulge = [0, 0, 0],
    folds = 0,
    creases = 0,
    lean = 0,
    seed = 1,
    detail = [8, 2, 6],
    steps = 3,
  }: Filling,
): Piece {
  const half: At = [w / 2, h / 2, d / 2]
  const r = Math.min(round, w / 2.1, h / 2.1, d / 2.1)
  const along = half.map((size, axis) => stops(size, r, detail[axis] as number, steps))
  const counts = along.map((list) => list.length - 1) as At
  const box = new BoxGeometry(2, 2, 2, ...counts)
  box.deleteAttribute('uv')
  box.deleteAttribute('normal')
  const shape = mergeVertices(box, 1e-4)
  const random = seeded(seed * 7919 + 13)
  const phase = Array.from({ length: 6 }, () => random() * Math.PI * 2) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ]
  const standing = h > d
  const position = shape.getAttribute('position')
  const p = new Vector3()
  const core = new Vector3()
  const own = creases ? new Float32Array(position.count).fill(1) : undefined
  for (let i = 0; i < position.count; i++) {
    const at = [0, 1, 2].map((axis) => {
      const step = ((position.getComponent(i, axis) + 1) / 2) * (counts[axis] as number)
      return along[axis]?.[Math.round(step)] as number
    }) as At
    p.set(...at)
    const [u, v, n] = at.map((value, axis) => value / (half[axis] as number)) as At
    // A rounded box: every point is equally far from a smaller box inside it.
    core.set(
      ...(at.map((value, axis) => {
        const limit = (half[axis] as number) - r
        return Math.max(-limit, Math.min(limit, value))
      }) as At),
    )
    p.sub(core).setLength(r).add(core)
    const flat = [1 - u * u, 1 - v * v, 1 - n * n] as At
    // The roots keep the filling full until close to the seam.
    p.x += Math.sign(u) * bulge[0] * Math.sqrt(flat[1] * flat[2]) * u * u
    p.y += Math.sign(v) * bulge[1] * Math.sqrt(flat[0] * flat[2]) * v * v
    p.z += Math.sign(n) * bulge[2] * Math.sqrt(flat[0] * flat[1]) * n * n
    if (folds) {
      const other = standing ? p.y : p.z
      // Strongest a little inside the seam, gone in the middle.
      const edge = Math.max(Math.abs(u), Math.abs(standing ? v : n))
      const near = edge ** 5 * (1 - edge ** 10) * 1.6
      const fold =
        Math.sin(p.x * 34 + phase[0] + 2 * Math.sin(other * 9 + phase[1])) +
        0.7 * Math.sin(other * 41 + phase[2] + 2 * Math.sin(p.x * 7 + phase[3]))
      // And a slow unevenness, because no filling is perfectly even.
      const slow = Math.sin(p.x * 8 + phase[4]) * Math.sin(other * 9 + phase[5])
      const by = folds * (fold * near + 1.3 * slow * Math.sqrt(flat[0]))
      if (standing) p.z += by * n
      else p.y += by * v
    }
    if (own && v > 0) {
      const bend = Math.sin(p.x * 3.1 + phase[1]) + Math.sin(p.z * 2.7 + phase[2])
      const ridge = (at: number) => (0.5 + 0.5 * Math.sin(at)) ** 2
      const high =
        ridge(p.x * 13 + p.z * 5 + 1.6 * bend + phase[0]) *
          (0.5 + 0.5 * Math.sin(p.z * 4 + phase[3])) +
        ridge(p.z * 12 - p.x * 7 + 1.9 * bend + phase[4]) *
          (0.5 + 0.5 * Math.sin(p.x * 5 + phase[5]))
      const free = Math.sqrt(Math.sqrt(flat[0] * flat[2]))
      p.y += creases * high * v * free
      own[i] = 1 - 0.19 * free * v * (1 - Math.min(1, high * 1.3))
    }
    position.setXYZ(i, p.x, p.y, p.z)
  }
  if (lean) shape.rotateX(-lean)
  shape.computeBoundingBox()
  const { min, max } = shape.boundingBox as Box3
  shape
    .translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2)
    .scale(w / (max.x - min.x), h / (max.y - min.y), d / (max.z - min.z))
    .translate(x, y + h / 2, z)
  shape.computeVertexNormals()
  return { shape, round: r, own }
}

/**
 * A board with extra points, `cuts` pieces along each axis. For boards that others stand on or lean
 * against, because shade is only known at the points.
 */
export function cutPanel(
  w: number,
  h: number,
  d: number,
  at: At,
  cuts: At,
  more: { shift?: number; grain?: Axis } = {},
): Piece {
  const round = Math.min(0.0018, w / 4, h / 4, d / 4)
  return {
    grain: longest(w, h, d),
    ...stuffed(w, h, d, at, { round, detail: cuts, steps: 1 }),
    ...more,
  }
}

/** Makes an upright piece thinner towards the floor, where it keeps `part` of its thickness. */
export function tapered(piece: Piece, part: number): Piece {
  const { shape } = piece
  shape.computeBoundingBox()
  const { min, max } = shape.boundingBox as Box3
  const position = shape.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const t = (position.getY(i) - min.y) / (max.y - min.y)
    const keep = part + (1 - part) * t
    const x = (min.x + max.x) / 2
    const z = (min.z + max.z) / 2
    position.setX(i, x + (position.getX(i) - x) * keep)
    position.setZ(i, z + (position.getZ(i) - z) * keep)
  }
  return piece
}

/** Evenly spread directions to look in from every point. */
const LOOKS = 40
const DIRECTIONS = new Float64Array(LOOKS * 3)
for (let i = 0; i < LOOKS; i++) {
  const y = 1 - (2 * i + 1) / LOOKS
  const angle = i * Math.PI * (3 - Math.sqrt(5))
  const side = Math.sqrt(1 - y * y)
  DIRECTIONS.set([Math.cos(angle) * side, y, Math.sin(angle) * side], i * 3)
}
/** Things further away than this give no shade, in metres. */
const REACH = 0.3
const STRENGTH = 0.85
/** Even a narrow gap is not quite black. */
const DARKEST = 0.3

/**
 * How much light reaches a point, from 0 to 1. `boxes` has six numbers for each: the lowest and the
 * highest corner. Runs a million times for a sofa, so it makes no objects.
 */
function lightAt(
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  boxes: Float64Array,
) {
  let sum = 0
  let hidden = 0
  for (let i = 0; i < DIRECTIONS.length; i += 3) {
    const dx = DIRECTIONS[i] as number
    const dy = DIRECTIONS[i + 1] as number
    const dz = DIRECTIONS[i + 2] as number
    const facing = nx * dx + ny * dy + nz * dz
    if (facing <= 0.02) continue
    sum += facing
    let nearest = REACH
    for (let b = 0; b < boxes.length; b += 6) {
      const x1 = ((boxes[b] as number) - x) / dx
      const x2 = ((boxes[b + 3] as number) - x) / dx
      let enter = Math.min(x1, x2)
      let leave = Math.max(x1, x2)
      if (enter >= nearest || leave <= 0) continue
      const y1 = ((boxes[b + 1] as number) - y) / dy
      const y2 = ((boxes[b + 4] as number) - y) / dy
      enter = Math.max(enter, Math.min(y1, y2))
      leave = Math.min(leave, Math.max(y1, y2))
      if (enter >= nearest || leave <= 0 || enter >= leave) continue
      const z1 = ((boxes[b + 2] as number) - z) / dz
      const z2 = ((boxes[b + 5] as number) - z) / dz
      enter = Math.max(enter, Math.min(z1, z2), 0)
      leave = Math.min(leave, Math.max(z1, z2))
      if (enter < leave && enter < nearest) nearest = enter
    }
    hidden += facing * (1 - nearest / REACH)
  }
  return Math.max(DARKEST, 1 - (STRENGTH * hidden) / sum)
}

/**
 * Darkens every point that has other pieces close to it. Light in the app is soft, and would hardly
 * show gaps between drawers or cushions otherwise. Pieces count as boxes.
 */
function shade(piece: Piece, all: { piece: Piece; box: Box3 }[]) {
  const position = piece.shape.getAttribute('position')
  const normal = piece.shape.getAttribute('normal')
  const colour = new Float32Array(position.count * 3)
  const reach = new Box3().setFromBufferAttribute(position as BufferAttribute).expandByScalar(REACH)
  const boxes = Float64Array.from(
    all
      .filter((other) => other.piece !== piece && other.box.intersectsBox(reach))
      .flatMap(({ box }) => [...box.min, ...box.max]),
  )
  for (let i = 0; i < position.count; i++) {
    const nx = normal.getX(i)
    const ny = normal.getY(i)
    const nz = normal.getZ(i)
    const light =
      (piece.own?.[i] ?? 1) *
      lightAt(
        position.getX(i) + nx * 0.0015,
        position.getY(i) + ny * 0.0015,
        position.getZ(i) + nz * 0.0015,
        nx,
        ny,
        nz,
        boxes,
      )
    // Light that got in there was reflected, which makes the shade a little warmer.
    colour[i * 3] = light
    colour[i * 3 + 1] = light * (0.97 + 0.03 * light)
    colour[i * 3 + 2] = light * (0.94 + 0.06 * light)
  }
  piece.shape.setAttribute('color', new Float32BufferAttribute(colour, 3))
}

/** Joins the pieces of every part, with shade and texture coordinates in metres. */
export function assemble(parts: Record<string, Piece[]>): Shapes {
  const boxes = Object.values(parts)
    .flat()
    .filter(({ thin }) => !thin)
    .map((piece) => {
      const box = new Box3().setFromBufferAttribute(
        piece.shape.getAttribute('position') as BufferAttribute,
      )
      return { piece, box: box.expandByScalar(-(piece.round ?? 0) * 0.3) }
    })
  return Object.fromEntries(
    Object.entries(parts).map(([id, pieces]) => [
      id,
      merge(
        pieces.map((piece) => {
          shade(piece, boxes)
          const done = projectUv(piece.shape, piece.grain)
          const uv = done.getAttribute('uv')
          if (piece.shift) {
            for (let i = 0; i < uv.count; i++) {
              uv.setXY(i, uv.getX(i) + piece.shift * 0.37, uv.getY(i) + piece.shift * 0.61)
            }
          }
          return done
        }),
      ),
    ]),
  )
}
