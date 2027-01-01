/** Short forms for what nearly every tool needs. */
import type { Defaults, Id, Level, PlanPointerEvent, WallShape } from '@/contracts'
import { activeLevel, projectStore, service } from '@/core'
import { stepFor } from './math'
import { SNAP_PIXELS } from './plan-view'

export const currentLevel = (): Level => activeLevel(projectStore.getState().project)
export const currentDefaults = (): Defaults => projectStore.getState().project.defaults
export const currentShapes = (): Record<Id, WallShape> =>
  service('geometry').wallShapes(currentLevel(), currentDefaults())

/** Alt switches snapping off. */
export const snapping = ({ alt, mmPerPixel }: PlanPointerEvent) =>
  alt ? undefined : { step: stepFor(mmPerPixel), radius: SNAP_PIXELS * mmPerPixel }
