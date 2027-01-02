/** Building blocks for generated items, in metres. All have real-size texture coordinates. */
import {
  Box3,
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Vec3 } from '@/contracts'
import type { Shapes } from './starter-type'

/** Centre of the footprint, and the height of the lower edge. */
type At = [x: number, y: number, z: number]
type Axis = 0 | 1 | 2

/** For faces looking along x, y and z: which axes u and v follow. */
const PROJECTION: [u: Axis, v: Axis][] = [
  [2, 1],
  [0, 2],
  [0, 1],
]

/** Gives every triangle texture coordinates in metres, seen along the axis it faces most. */
export function projectUv(geometry: BufferGeometry, grain?: Axis): BufferGeometry {
  const p = geometry.index ? geometry.toNonIndexed() : geometry
  const { array } = p.getAttribute('position')
  const uv = new Float32Array((array.length / 3) * 2)
  const at = (vertex: number, axis: number) => array[vertex * 3 + axis] as number
  for (let i = 0; i < array.length / 3; i += 3) {
    const a = [0, 1, 2].map((axis) => at(i + 1, axis) - at(i, axis)) as At
    const b = [0, 1, 2].map((axis) => at(i + 2, axis) - at(i, axis)) as At
    const normal = [
      Math.abs(a[1] * b[2] - a[2] * b[1]),
      Math.abs(a[2] * b[0] - a[0] * b[2]),
      Math.abs(a[0] * b[1] - a[1] * b[0]),
    ]
    const [first, second] = PROJECTION[normal.indexOf(Math.max(...normal))] ?? [0, 1]
    const turned = second === grain
    for (let vertex = i; vertex < i + 3; vertex++) {
      uv[vertex * 2] = at(vertex, turned ? second : first)
      uv[vertex * 2 + 1] = at(vertex, turned ? first : second)
    }
  }
  return p.setAttribute('uv', new Float32BufferAttribute(uv, 2))
}

/** A sharp-edged box. Textures run along its longest side, like the grain of a board. */
export function board(w: number, h: number, d: number, [x, y, z]: At = [0, 0, 0]) {
  const longest = [w, h, d].indexOf(Math.max(w, h, d)) as Axis
  return projectUv(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), longest)
}

/** A box with round edges, for cushions. */
export function cushion(w: number, h: number, d: number, [x, y, z]: At, radius = 0.05) {
  const r = Math.min(radius, w / 2.5, h / 2.5, d / 2.5)
  return projectUv(new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y + h / 2, z))
}

/** A round bar or disc. */
export function rod(top: number, bottom: number, h: number, [x, y, z]: At, sides = 24) {
  return projectUv(new CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z))
}

export function merge(pieces: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(pieces)
  if (!merged) throw new Error('The pieces have different attributes')
  return merged
}

export function boundsOf(shapes: Shapes): Box3 {
  const bounds = new Box3()
  for (const shape of Object.values(shapes)) {
    shape.computeBoundingBox()
    if (shape.boundingBox) bounds.union(shape.boundingBox)
  }
  return bounds
}

/** Moves and stretches the shapes together until they stand at the origin and fill `size`. */
export function stretchTo(shapes: Shapes, size: Vec3): Shapes {
  const { min, max } = boundsOf(shapes)
  for (const shape of Object.values(shapes)) {
    shape
      .translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2)
      .scale(size.x / (max.x - min.x), size.y / (max.y - min.y), size.z / (max.z - min.z))
    // Pictures keep coordinates from 0 to 1.
    if (!shape.userData.keepUv) projectUv(shape)
    shape.computeBoundingBox()
  }
  return shapes
}
