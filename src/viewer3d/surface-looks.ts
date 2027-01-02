/**
 * How plain surfaces of the flat are shown. Only the picture: the project, and so the colour that
 * somebody chose, stays as it is.
 */
import type { MaterialUse } from '@/contracts'
import { PAINT, paint } from '@/core'

/** The same paint with the unevenness that a roller leaves. */
const WALL_PAINT = 'materials.wallPaint'
const FLOOR_BOARDS = 'materials.oakBoards'

/** What every new floor had before it was made of boards. */
const start = paint('#c9a57b')

/** Paint keeps its colour and shine. Every other material is shown as it is. */
export function onWall(use: MaterialUse): MaterialUse {
  if (use.materialId !== PAINT) return use
  const { tint, glossiness } = use
  return { materialId: WALL_PAINT, tint, glossiness }
}

/** In older projects, a floor nobody has chosen is shown as boards in the same colour too. */
export function onFloor(use: MaterialUse): MaterialUse {
  const keys = new Set([...Object.keys(use), ...Object.keys(start)]) as Set<keyof MaterialUse>
  const untouched = [...keys].every((key) => use[key] === start[key])
  return untouched ? { materialId: FLOOR_BOARDS, tint: start.tint } : use
}
