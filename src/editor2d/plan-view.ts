import { createStore } from 'zustand/vanilla'
import type { Id, Level, Point } from '@/contracts'
import { clamp, rectangle } from './math'

/** Which part of the plan is shown. Kept while the 3D view is open. */
export type PlanViewport = {
  /** Plan position of the top left corner. Undefined until the plan was shown once. */
  origin?: Point
  mmPerPixel: number
  /** Of the plan on the screen, in pixels. */
  size?: { width: number; height: number }
  /** The project this view was fitted to. */
  projectId?: Id
  /** Corners of the underlay, once its image is loaded. */
  underlay?: Point[]
  /** Dimension lines can be hidden. */
  dimensions: boolean
}

export const viewport = createStore<PlanViewport>(() => ({ mmPerPixel: 10, dimensions: true }))

/** How near the pointer must be to snap, in screen pixels. */
export const SNAP_PIXELS = 12

const MIN_ZOOM = 0.5
const MAX_ZOOM = 100
/** Shown around the middle while nothing is drawn yet. */
const EMPTY = [
  { x: 0, y: 0 },
  { x: 8000, y: 6000 },
]
/** Share of the window to fill, which leaves space for the toolbars. */
const FILL = { x: 0.6, y: 0.7 }

/** Everything that is drawn on a level. */
function extent(level: Level, underlay: Point[] = []): Point[] {
  const points = [
    ...Object.values(level.nodes),
    ...Object.values(level.columns).flatMap(({ position, size, rotation }) =>
      rectangle(position, size.x, size.z, rotation),
    ),
    ...Object.values(level.items).flatMap(({ position, size, rotationY }) =>
      rectangle({ x: position.x, y: position.z }, size.x, size.z, rotationY),
    ),
    ...(level.underlay ? underlay : []),
  ]
  return points.length ? points : EMPTY
}

export function showLevel(level: Level, width: number, height: number) {
  const points = extent(level, viewport.getState().underlay)
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
  const scale = Math.max((right - left) / (width * FILL.x), (bottom - top) / (height * FILL.y))
  const mmPerPixel = clamp(scale, MIN_ZOOM, MAX_ZOOM)
  viewport.setState({
    mmPerPixel,
    origin: {
      x: (left + right - width * mmPerPixel) / 2,
      y: (top + bottom - height * mmPerPixel) / 2,
    },
  })
}

/** Shows the whole flat. */
export function fitView(level: Level) {
  const { size } = viewport.getState()
  if (size) showLevel(level, size.width, size.height)
}

/** Zooms so that the plan point under the pointer stays there. */
export function zoomAt(pixel: Point, factor: number) {
  const { origin = { x: 0, y: 0 }, mmPerPixel } = viewport.getState()
  const next = clamp(mmPerPixel * factor, MIN_ZOOM, MAX_ZOOM)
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

/** Zoom factor for a wheel event. A trackpad pinch arrives as a wheel with Ctrl and small steps. */
export function wheelFactor({
  deltaY,
  deltaMode,
  ctrlKey,
}: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  // Some browsers count lines or pages instead of pixels.
  const pixels = deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 400 : 1)
  const speed = ctrlKey && Math.abs(pixels) < 50 ? 0.01 : 0.0015
  return Math.exp(clamp(pixels * speed, -0.5, 0.5))
}
