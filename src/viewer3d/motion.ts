/** Camera calculations without three.js: looking, walking and flying. */
import { type CameraPose, type Point, toRadians } from '@/contracts'
import { clamp } from './plane'

const DEGREES_PER_PIXEL = 0.17
const MAX_PITCH = 89
const LOWEST = 100
/** Small enough that nobody passes through a thin wall between two checks. */
const STEP = 40
const FAST = 2

/** What the held keys ask for, each between -1 and 1. */
export type Push = { right: number; forward: number; up: number; turn: number; fast: boolean }

const KEYS: Record<string, Partial<Push>> = {
  KeyW: { forward: 1 },
  ArrowUp: { forward: 1 },
  KeyS: { forward: -1 },
  ArrowDown: { forward: -1 },
  KeyD: { right: 1 },
  KeyA: { right: -1 },
  ArrowLeft: { turn: 1 },
  ArrowRight: { turn: -1 },
  KeyE: { up: 1 },
  KeyQ: { up: -1 },
  ShiftLeft: { fast: true },
  ShiftRight: { fast: true },
}

export const isMotionKey = (code: string) => code in KEYS

export function pushOf(held: Iterable<string>): Push {
  const push: Push = { right: 0, forward: 0, up: 0, turn: 0, fast: false }
  for (const code of held) {
    const key = KEYS[code]
    if (!key) continue
    push.right += key.right ?? 0
    push.forward += key.forward ?? 0
    push.up += key.up ?? 0
    push.turn += key.turn ?? 0
    push.fast ||= key.fast ?? false
  }
  for (const axis of ['right', 'forward', 'up', 'turn'] as const) {
    push[axis] = clamp(push[axis], -1, 1)
  }
  return push
}

/** Turns the view by a pointer movement in pixels. */
export const look = (pose: CameraPose, dx: number, dy: number): CameraPose => ({
  ...pose,
  yaw: pose.yaw - dx * DEGREES_PER_PIXEL,
  pitch: clamp(pose.pitch - dy * DEGREES_PER_PIXEL, -MAX_PITCH, MAX_PITCH),
})

const TURN_SPEED = 100 // degrees per second

/** The pose after `seconds`, with `speed` in millimetres per second. */
export function advancePose(
  pose: CameraPose,
  push: Push,
  seconds: number,
  speed: number,
  options: { flying: boolean; walk?: (from: Point, to: Point) => Point },
): CameraPose {
  const { position } = pose
  const turned = { ...pose, yaw: pose.yaw + push.turn * TURN_SPEED * seconds }
  const up = options.flying ? push.up : 0
  const length = Math.hypot(push.right, push.forward, up)
  if (!length) return turned
  const distance = speed * seconds * (push.fast ? FAST : 1)
  const scale = distance / Math.max(1, length)
  const yaw = toRadians(turned.yaw)
  const pitch = options.flying ? toRadians(pose.pitch) : 0
  const ahead = push.forward * Math.cos(pitch)
  const dx = (push.right * Math.cos(yaw) - ahead * Math.sin(yaw)) * scale
  const dz = (-push.right * Math.sin(yaw) - ahead * Math.cos(yaw)) * scale
  if (options.flying) {
    const y = Math.max(LOWEST, position.y + (up + push.forward * Math.sin(pitch)) * scale)
    return { ...turned, position: { x: position.x + dx, y, z: position.z + dz } }
  }
  const walk = options.walk ?? ((_, to) => to)
  const steps = Math.ceil(distance / STEP)
  let point: Point = { x: position.x, y: position.z }
  for (let i = 0; i < steps; i++) {
    point = walk(point, { x: point.x + dx / steps, y: point.y + dz / steps })
  }
  return { ...turned, position: { x: point.x, y: position.y, z: point.y } }
}

const DOOR_SPEED = 2.6 // radians per second

/** One step of a door that turns from `angle` to `goal`. */
export const turnDoor = (angle: number, goal: number, seconds: number) => {
  const step = DOOR_SPEED * seconds
  return Math.abs(goal - angle) <= step ? goal : angle + Math.sign(goal - angle) * step
}
