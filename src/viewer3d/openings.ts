/**
 * Door frames, door leaves, window frames and panes. Built in the opening's own axes: x runs along
 * the wall from the opening's first edge, z across it with the wall's right side at positive z.
 * So moving a wall moves them without building them again.
 */
import { DoubleSide, MeshStandardMaterial } from 'three'
import type { Opening, Point, Vec3 } from '@/contracts'
import { MeshBuilder, type Rectangle } from './mesh-builder'
import { add, clamp, contains, edges } from './plane'

export type OpeningSpec = {
  kind: Opening['kind']
  swing: NonNullable<Opening['swing']>
  width: number
  sill: number
  top: number
  thickness: number
  /** Free wall beside and above the opening, for the strips around a door. */
  room: { start: number; end: number; above: number }
  /** Whether there is a room on each side. */
  inside: { left: boolean; right: boolean }
}

const LINING = 30
const CASING = 60
const CASING_DEPTH = 12
const LEAF = 40
const GAP = 3
const HANDLE_HEIGHT = 1050

export const casingWidths = ({ room }: OpeningSpec) => ({
  start: clamp(room.start, 0, CASING),
  end: clamp(room.end, 0, CASING),
  above: clamp(room.above, 0, CASING),
})

const lining = ({ width }: OpeningSpec) => Math.min(LINING, width / 10)
const leafDepth = ({ thickness }: OpeningSpec) => Math.min(LEAF, thickness)

/** Where a door turns. `sign` is the direction of three.js `rotation.y` that opens it. */
export function hingeOf(spec: OpeningSpec) {
  const [side, way] = spec.swing.split('-')
  const left = side === 'left'
  const inwards = way === 'in'
  return {
    x: left ? lining(spec) + GAP : spec.width - lining(spec) - GAP,
    z: (inwards ? -1 : 1) * (spec.thickness / 2),
    /** Turn of the closed leaf, which runs along x from the hinge. */
    closed: left ? 0 : Math.PI,
    sign: left === inwards ? 1 : -1,
    length: spec.width - 2 * (lining(spec) + GAP),
  }
}

export function doorFrame(spec: OpeningSpec) {
  const builder = new MeshBuilder()
  const { width, sill, top, thickness } = spec
  const board = lining(spec)
  const half = thickness / 2
  const casing = casingWidths(spec)
  const inwards = spec.swing.endsWith('in')
  // The leaf closes against a stop that fills the rest of the depth.
  const stop: [number, number] = inwards
    ? [-half + leafDepth(spec) + 1, half]
    : [-half, half - leafDepth(spec) - 1]
  const border = (edge: number, z: [number, number], from = 0) => {
    builder.box(0, [from, edge], [sill, top - from], z)
    builder.box(0, [width - edge, width - from], [sill, top - from], z)
    builder.box(0, [edge, width - edge], [top - edge, top - from], z)
  }
  border(board, [-half, half])
  if (stop[1] - stop[0] > 5) border(board + 12, stop, board)
  const inner = board / 2
  for (const z of [
    [-half - CASING_DEPTH, -half],
    [half, half + CASING_DEPTH],
  ] as [number, number][]) {
    builder.box(0, [-casing.start, inner], [sill, top + casing.above], z)
    builder.box(0, [width - inner, width + casing.end], [sill, top + casing.above], z)
    builder.box(0, [inner, width - inner], [top - inner, top + casing.above], z)
  }
  return builder.build()
}

/** The leaf and its handle, with the hinge at the origin and the closed leaf along x. */
export function doorLeaf(spec: OpeningSpec) {
  const { length, sign } = hingeOf(spec)
  const depth = leafDepth(spec)
  const [near, far] = sign > 0 ? [0, depth] : [-depth, 0]
  const bottom = spec.sill + 6
  const top = spec.top - lining(spec) - GAP
  const leaf = new MeshBuilder()
  leaf.box(0, [0, length], [bottom, top], [near, far])
  const handle = new MeshBuilder()
  const y = Math.min(spec.sill + HANDLE_HEIGHT, (bottom + top) / 2)
  const x = length - Math.min(60, length / 4)
  for (const [face, out] of [
    [near, -1],
    [far, 1],
  ] as const) {
    const across = (from: number, to: number): [number, number] =>
      out > 0 ? [face + from, face + to] : [face - to, face - from]
    handle.box(0, [x - 20, x + 20], [y - 90, y + 50], across(0, 6))
    handle.box(0, [x - 9, x + 9], [y - 9, y + 9], across(6, 42))
    handle.box(0, [x - Math.min(115, length / 3), x + 9], [y - 9, y + 9], across(42, 56))
  }
  return { leaf: leaf.build(), handle: handle.build() }
}

/** How far a door opens, in radians: a right angle, or less when a wall is in the way. */
export function openAngle(
  hinge: Point,
  closed: number,
  sign: number,
  length: number,
  obstacles: readonly Point[][],
) {
  for (let degrees = 90; degrees > 20; degrees -= 5) {
    const turn = closed + (sign * degrees * Math.PI) / 180
    const direction = { x: Math.cos(turn), y: -Math.sin(turn) }
    const free = [0.3, 0.5, 0.7, 0.85, 1].every((part) => {
      const point = add(hinge, direction, length * part)
      return !obstacles.some((outline) => contains(outline, point))
    })
    if (free) return (degrees * Math.PI) / 180
  }
  return Math.PI / 9
}

const SASH_WIDTH = 1100

export function windowParts(spec: OpeningSpec) {
  const { width, sill, top, thickness, inside } = spec
  const frame = new MeshBuilder()
  const pane = new MeshBuilder()
  const height = top - sill
  const depth = Math.min(70, thickness)
  // Towards the outside when there is one, so that the sill is inside.
  const outside = Number(!inside.right) - Number(!inside.left)
  const middle = outside * Math.max(0, thickness / 2 - depth / 2 - 30)
  const outer: [number, number] = [middle - depth / 2, middle + depth / 2]
  const profile = Math.min(45, width / 12, height / 12)
  const count = clamp(Math.round(width / SASH_WIDTH), 1, 8)
  const step = (width - profile) / count
  frame.box(0, [0, width], [sill, sill + profile], outer)
  frame.box(0, [0, width], [top - profile, top], outer)
  for (let i = 0; i <= count; i++) {
    frame.box(0, [i * step, i * step + profile], [sill + profile, top - profile], outer)
  }
  const shift = -(outside || 1) * 10
  const sash: [number, number] = [middle + shift - depth * 0.4, middle + shift + depth * 0.4]
  for (let i = 0; i < count; i++) {
    const [x0, x1] = [i * step + profile, (i + 1) * step]
    const [y0, y1] = [sill + profile, top - profile]
    frame.box(0, [x0, x1], [y0, y0 + profile], sash)
    frame.box(0, [x0, x1], [y1 - profile, y1], sash)
    frame.box(0, [x0, x0 + profile], [y0 + profile, y1 - profile], sash)
    frame.box(0, [x1 - profile, x1], [y0 + profile, y1 - profile], sash)
    const z = middle + shift
    pane.panel(
      0,
      { x: x0 + profile, y: z },
      { x: x1 - profile, y: z },
      [y0 + profile, y1 - profile],
      x0 + profile,
    )
  }
  if (sill > 200) {
    const reach = thickness / 2 + 30
    if (inside.right) frame.box(0, [0, width], [sill, sill + 20], [outer[1], reach])
    if (inside.left) frame.box(0, [0, width], [sill, sill + 20], [-reach, outer[0]])
  }
  return { frame: frame.build(), pane: pane.build() }
}

/** Shared by all windows. */
export const glass = new MeshStandardMaterial({
  color: '#dcebef',
  transparent: true,
  opacity: 0.16,
  roughness: 0.05,
  depthWrite: false,
  side: DoubleSide,
  forceSinglePass: true,
})

/** A column standing at the origin. Every side is measured from its own left end. */
export function columnGeometry({ x, y, z }: Vec3, zones: readonly Rectangle[]) {
  const builder = new MeshBuilder()
  const ring = [
    { x: -x / 2, y: z / 2 },
    { x: x / 2, y: z / 2 },
    { x: x / 2, y: -z / 2 },
    { x: -x / 2, y: -z / 2 },
  ]
  for (const [left, right] of edges(ring)) {
    builder.panel(0, left, right, [0, y], 0, { slot: 1, list: zones })
  }
  builder.flat(0, ring, [], y, 'up')
  builder.flat(0, ring, [], 0, 'down')
  return builder.build()
}
