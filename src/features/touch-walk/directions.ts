/** Which motion keys a finger on the round pad stands for. */
import type { Point } from '@/contracts'

/** Near the middle the finger rests without moving, as a share of the radius. */
const REST = 0.22
/** Sine of 22.5 degrees: eight directions, each as wide as the others. */
const SLANT = 0.383

/** `offset` is from the middle of the pad, in shares of its radius, y down. */
export function keysFor({ x, y }: Point): string[] {
  const length = Math.hypot(x, y)
  if (length < REST) return []
  const keys: string[] = []
  if (-y / length > SLANT) keys.push('KeyW')
  if (y / length > SLANT) keys.push('KeyS')
  if (-x / length > SLANT) keys.push('KeyA')
  if (x / length > SLANT) keys.push('KeyD')
  return keys
}

const WIDEST = 64
const NARROWEST = 20
const half = (degrees: number) => Math.tan((degrees * Math.PI) / 360)

/** Opening angle of the camera after two fingers moved apart by `factor`, in degrees. */
export function zoomed(angle: number, factor: number): number {
  const next = (Math.atan(half(angle) / factor) * 360) / Math.PI
  return Math.max(NARROWEST, Math.min(WIDEST, next))
}
