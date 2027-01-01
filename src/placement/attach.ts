/** Where attached items are, and the other way round. */
import type { Attachment, Id, Item, Point, Vec3 } from '@/contracts'
import type { Face, Run } from './scene'
import { add, axes, clamp, dot, facing, planOf, sameTurn, sub, tidy, turn } from './shapes'

export type Pose = { position: Vec3; rotationY: number }
type OnWall = Extract<Attachment, { kind: 'wall' }>
type OnItem = Extract<Attachment, { kind: 'item' }>

export const pose = (at: Point, height: number, rotationY: number): Pose => ({
  position: { x: tidy(at.x), y: tidy(height), z: tidy(at.y) },
  rotationY: tidy(rotationY),
})

/** Two poses within a hundredth of a millimetre are the same. */
export const samePose = (a: Pose, b: Pose) =>
  samePoint(a.position, b.position) && sameTurn(a.rotationY, b.rotationY, 0.01)
export const samePoint = (a: Vec3, b: Vec3) =>
  Math.abs(a.x - b.x) <= 0.01 && Math.abs(a.y - b.y) <= 0.01 && Math.abs(a.z - b.z) <= 0.01

/** Hanging on a wall side at `u`, `height` above the floor. */
export function hang(face: Face, u: number, height: number, depth: number) {
  const point = add(add(face.origin, face.along, u), face.normal, face.half + depth / 2)
  const attachedTo: OnWall = {
    kind: 'wall',
    wallId: face.wallId,
    side: face.side,
    at: { x: tidy(u), y: tidy(height) },
  }
  return { ...pose(point, height, facing(face.normal)), attachedTo }
}

/** Same, by the distance along a run. Attaches to the wall that is behind the item's centre. */
export function hangOnRun(run: Run, distance: number, height: number, depth: number) {
  const face =
    run.faces.find((face) => distance <= face.offset + face.end) ?? (run.faces.at(-1) as Face)
  return hang(face, distance - face.offset, height, depth)
}

/** Keeps something within the visible wall. What is too wide goes in the middle. */
export const withinRun = (run: Run, distance: number, width: number) =>
  clamp(distance, run.start + width / 2, run.end - width / 2)

/** Bottom height within the wall. What is too high stands on the floor. */
export const withinHeight = (limit: number, bottom: number, height: number) =>
  Math.max(0, Math.min(bottom, limit - height))

/** A point relative to an item, before its rotation. */
export function toLocal(parent: Pose, position: Vec3): Vec3 {
  const { right, front } = axes(parent.rotationY)
  const from = sub(planOf(position), planOf(parent.position))
  return {
    x: tidy(dot(from, right)),
    y: tidy(position.y - parent.position.y),
    z: tidy(dot(from, front)),
  }
}

export function standOn(parent: Pose, { offset, rotation }: Pick<OnItem, 'offset' | 'rotation'>) {
  const { right, front } = axes(parent.rotationY)
  const point = add(add(planOf(parent.position), right, offset.x), front, offset.z)
  return pose(point, parent.position.y + offset.y, turn(parent.rotationY + rotation))
}

/** Half the room an item takes on another one, along that one's axes. */
export function halfOn(size: Vec3, rotation: number): Point {
  const { right, front } = axes(rotation)
  return {
    x: (Math.abs(right.x) * size.x + Math.abs(front.x) * size.z) / 2,
    y: (Math.abs(right.y) * size.x + Math.abs(front.y) * size.z) / 2,
  }
}

/** Walks up from what an item stands on. Stops in a circle. */
export function carriersOf(items: Record<Id, Item>, attachedTo?: Attachment): Set<Id> {
  const found = new Set<Id>()
  let next = attachedTo
  while (next?.kind === 'item' && !found.has(next.itemId)) {
    found.add(next.itemId)
    next = items[next.itemId]?.attachedTo
  }
  return found
}

