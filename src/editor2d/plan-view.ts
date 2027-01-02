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
  /** The `origin` that showed the whole flat. Another one means that somebody moved the view. */
  fitted?: Point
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
/**
 * Space for the panels around the plan, and its dimension lines, in pixels. Always the same, so that
 * the plan never moves when something is selected and the right panel opens. See src/ui/shell.css.
 */
const MARGIN = { left: 306, right: 330, top: 100, bottom: 150 }
/** On narrow screens the plan goes below the panels instead. Matches shell.css. */
const WIDE = 960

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
  const beside = width - MARGIN.left - MARGIN.right
  const space =
    width >= WIDE
      ? { left: MARGIN.left, width: beside }
      : { left: width * 0.08, width: width * 0.84 }
  // On short screens give up dimension padding before fitting behind the toolbars.
  const inset = Math.min(MARGIN.top, height * 0.39)
  const bottomInset = Math.min(MARGIN.bottom, height * 0.3)
  const free = Math.min(
    height - inset - bottomInset,
    Math.max(height - MARGIN.top - MARGIN.bottom, height * 0.4),
  )
  const scale = Math.max((right - left) / space.width, (bottom - top) / free)
  const mmPerPixel = clamp(scale, MIN_ZOOM, MAX_ZOOM)
  viewport.setState({
    mmPerPixel,
    origin: {
      x: (left + right) / 2 - (space.left + space.width / 2) * mmPerPixel,
      y: (top + bottom) / 2 - (inset + free / 2) * mmPerPixel,
    },
  })
}

/** Shows the whole flat. */
export function fitView(level: Level) {
  const { size } = viewport.getState()
  if (!size) return
  showLevel(level, size.width, size.height)
  viewport.setState(({ origin }) => ({ fitted: origin }))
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
