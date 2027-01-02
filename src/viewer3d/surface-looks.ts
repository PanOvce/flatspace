/**
 * How plain surfaces of the flat are shown. Only the picture: the project, and so the colour that
 * somebody chose, stays as it is.
 */
import type { MaterialUse } from '@/contracts'
import { defaultFloorFinish, PAINT } from '@/core'

/** The same paint with the unevenness that a roller leaves. */
const WALL_PAINT = 'materials.wallPaint'
const FLOOR_BOARDS = 'materials.oakBoards'

const start = defaultFloorFinish().base

/** Paint keeps its colour and shine. Every other material is shown as it is. */
export function onWall(use: MaterialUse): MaterialUse {
  if (use.materialId !== PAINT) return use
  const { tint, glossiness } = use
  return { materialId: WALL_PAINT, tint, glossiness }
}

/** A floor nobody has chosen yet is made of boards, in the same colour. */
export function onFloor(use: MaterialUse): MaterialUse {
  const keys = new Set([...Object.keys(use), ...Object.keys(start)]) as Set<keyof MaterialUse>
  const untouched = [...keys].every((key) => use[key] === start[key])
  return untouched && start.materialId === PAINT
    ? { materialId: FLOOR_BOARDS, tint: start.tint }
    : use
}
