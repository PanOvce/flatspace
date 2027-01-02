/** Building blocks for ceramic, taps and lamp shades: round shapes made of outlines above each other. */
import {
  Box3,
  type BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
} from 'three'
import type { Vec3 } from '@/contracts'
import { type At, bar, type Piece } from './detail'

export type Section = {
  y: number
  w: number
  /** The outline reaches from `back` to `front`. */
  back: number
  front: number
  x?: number
  /** 2 is an ellipse, 20 almost a rectangle. `behind` is for the half at the back. */
  power?: number
  behind?: number
  /** Where the outline is widest, from 0 at the back to 1 at the front. */
  widest?: number
  /** Light that gets there, from 0 to 1. For the inside of a bowl. */
  light?: number
}

const SIDES = 48

const curved = (value: number, power: number) => Math.sign(value) * Math.abs(value) ** (2 / power)

function outline(section: Section, sides: number): At[] {
  const { y, w, back, front, x = 0, power = 2, behind = power, widest = 0.5 } = section
  const middle = back + (front - back) * widest
  return Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * 2 * Math.PI
    const [across, along] = [Math.cos(angle), Math.sin(angle)]
    const p = along < 0 ? behind : power
    const reach = along < 0 ? middle - back : front - middle
    return [x + (w / 2) * curved(across, p), y, middle + reach * curved(along, p)]
  })
}

/**
 * A skin over outlines. Upwards it is the outside, and back down again the inside. Sections close
 * together make an edge. `caps` close the first and the last one.
 */
export function skin(
  sections: Section[],
  { caps = [true, true], sides = SIDES, thin = false } = {},
): Piece {
  const points = sections.map((section) => outline(section, sides))
  const positions = points.flat(2)
  const own = sections.flatMap(({ light = 1 }) => Array<number>(sides).fill(light))
  const index: number[] = []
  for (let ring = 0; ring < sections.length - 1; ring++) {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [ring * sides + i, ring * sides + ((i + 1) % sides)]
      index.push(a, a + sides, b, b, a + sides, b + sides)
    }
  }
  for (const [end, ring] of [
    [0, points[0]],
    [1, points.at(-1)],
  ] as const) {
    if (!caps[end] || !ring) continue
    // Points of its own, so that the edge around it stays sharp.
    const first = positions.length / 3
    const centre = [0, 1, 2].map((axis) => ring.reduce((sum, p) => sum + (p[axis] ?? 0), 0) / sides)
    positions.push(...ring.flat(), ...centre)
    const light = (end ? sections.at(-1) : sections[0])?.light ?? 1
    own.push(...Array<number>(sides + 1).fill(light))
    for (let i = 0; i < sides; i++) {
      const [a, b] = [first + i, first + ((i + 1) % sides)]
      index.push(...(end ? [a, first + sides, b] : [a, b, first + sides]))
    }
  }
  const shape = new BufferGeometry()
    .setIndex(index)
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.computeVertexNormals()
  return { shape, own: Float32Array.from(own), thin }
}

/** A block with a round plan and round edges, by its lower edge. */
export function block(
  w: number,
  h: number,
  d: number,
  [x, y, z]: At,
  { round = 0.01, power = 14, thin = false } = {},
): Piece {
  const r = Math.min(round, h / 2.1, w / 4, d / 4)
  const at = (height: number, inset: number): Section => ({
    y: y + height,
    x,
    w: w - 2 * inset,
    back: z - d / 2 + inset,
    front: z + d / 2 - inset,
    power,
  })
  const steps = [0, 0.3, 0.6, 1]
  const edge = steps.map((t) => {
    const angle = (t * Math.PI) / 2
    return [r * (1 - Math.cos(angle)), r * (1 - Math.sin(angle))] as const
  })
  return skin(
    [
      ...[...edge].map(([up, inset]) => at(up, inset)),
      ...[...edge].reverse().map(([up, inset]) => at(h - up, inset)),
    ],
    { thin },
  )
}

/** A bent pipe through these points. */
export const pipe = (points: At[], radius: number, steps = 32): Piece => ({
  shape: new TubeGeometry(
    new CatmullRomCurve3(
      points.map((p) => new Vector3(...p)),
      false,
      'catmullrom',
      0.5,
    ),
    steps,
    radius,
    12,
  ),
  thin: true,
})

/** A mixer tap of this height, standing at (x, y, z) and reaching forward. */
export function mixer([x, y, z]: At, height: number, reach: number): Piece[] {
  const r = Math.min(0.021, height / 5)
  const body = height * 0.8
  const spout = body * 0.72
  const lever = height - body
  return [
    bar(0.006, r * 1.35, 1, [x, y + 0.003, z]),
    bar(body, r, 1, [x, y + body / 2, z]),
    pipe(
      [
        [x, y + spout, z],
        [x, y + spout + r * 0.35, z + reach * 0.45],
        [x, y + spout, z + reach * 0.85],
        [x, y + spout - r * 0.9, z + reach],
      ],
      r * 0.62,
    ),
    bar(lever * 0.45, r * 0.96, 1, [x, y + body + lever * 0.25, z]),
    bar(reach * 0.62, lever * 0.17, 2, [x, y + height - lever * 0.17, z + reach * 0.24]),
  ]
}

/** The last small correction, so that the pieces together are exactly as large as asked for. */
export function fitted(parts: Record<string, Piece[]>, size: Vec3): Record<string, Piece[]> {
  const bounds = new Box3()
  const shapes = Object.values(parts).flatMap((pieces) => pieces.map(({ shape }) => shape))
  const box = new Box3()
  for (const shape of shapes)
    bounds.union(box.setFromBufferAttribute(shape.getAttribute('position') as BufferAttribute))
  const { min, max } = bounds
  for (const shape of shapes)
    shape
      .translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2)
      .scale(size.x / (max.x - min.x), size.y / (max.y - min.y), size.z / (max.z - min.z))
  return parts
}
