import { createStore } from 'zustand/vanilla'
import type { Level, Point } from '@/contracts'

/** Which part of the plan is shown. Kept while the 3D view is open. */
export type PlanViewport = {
  /** Plan position of the top left corner. Undefined until the plan was shown once. */
  origin?: Point
  mmPerPixel: number
}

export const viewport = createStore<PlanViewport>(() => ({ mmPerPixel: 10 }))

const MIN_ZOOM = 0.5
const MAX_ZOOM = 100
/** Shown around the middle while nothing is drawn yet. */
const EMPTY_SIZE = { x: 8000, y: 6000 }

export function showLevel(level: Level, width: number, height: number) {
  const points = Object.values(level.nodes)
  const xs = points.length ? points.map((p) => p.x) : [0, EMPTY_SIZE.x]
  const ys = points.length ? points.map((p) => p.y) : [0, EMPTY_SIZE.y]
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
  const scale = Math.max((right - left) / (width * 0.6), (bottom - top) / (height * 0.7))
  const mmPerPixel = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale))
  viewport.setState({
    mmPerPixel,
    origin: {
      x: (left + right - width * mmPerPixel) / 2,
      y: (top + bottom - height * mmPerPixel) / 2,
    },
  })
}

/** Zooms so that the plan point under the pointer stays there. */
export function zoomAt(pixel: Point, factor: number) {
  const { origin = { x: 0, y: 0 }, mmPerPixel } = viewport.getState()
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, mmPerPixel * factor))
  const change = mmPerPixel - next
  viewport.setState({
    mmPerPixel: next,
    origin: { x: origin.x + pixel.x * change, y: origin.y + pixel.y * change },
  })
}

export function pan(dx: number, dy: number) {
  const { origin = { x: 0, y: 0 }, mmPerPixel } = viewport.getState()
  viewport.setState({ origin: { x: origin.x - dx * mmPerPixel, y: origin.y - dy * mmPerPixel } })
}
