/** The picture in the dialog: fitted, zoomable, with a magnifier and things drawn on top. */
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { Point } from '@/contracts'
import { Button, Icon } from '@/ui/controls'
import type { Rect, Size } from './preparation'
import { clamp, combine, type Matrix } from './transform'

/** What is shown: part of the loaded picture, and where its pixels go. */
export type Shown = Size & { canvas: HTMLCanvasElement; part: Rect; matrix: Matrix }
/** From the shown picture to the screen: `pixel * scale + offset`. */
export type View = { scale: number; x: number; y: number }

export const toScreen = ({ scale, x, y }: View, point: Point): Point => ({
  x: point.x * scale + x,
  y: point.y * scale + y,
})

const PADDING = 24
const MAX_ZOOM = 30
const LOUPE = 168

function draw(target: HTMLCanvasElement, size: Size, shown: Shown, view: View) {
  const density = window.devicePixelRatio || 1
  const [width, height] = [Math.round(size.width * density), Math.round(size.height * density)]
  if (target.width !== width) target.width = width
  if (target.height !== height) target.height = height
  const context = target.getContext('2d')
  if (!context) return
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, width, height)
  const screen: Matrix = [
    view.scale * density,
    0,
    0,
    view.scale * density,
    view.x * density,
    view.y * density,
  ]
  context.setTransform(...screen)
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, shown.width, shown.height)
  context.setTransform(...combine(screen, shown.matrix))
  context.imageSmoothingQuality = 'medium'
  const { x, y, width: w, height: h } = shown.part
  context.drawImage(shown.canvas, x, y, w, h, x, y, w, h)
}

/** A strongly enlarged piece of the picture with a cross on one point. */
function Loupe({
  shown,
  point,
  view,
  left,
}: {
  shown: Shown
  point: Point
  view: View
  left: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (!canvas.current) return
    const scale = clamp(view.scale * 5, 1.5, 12)
    const size = { width: LOUPE, height: LOUPE }
    draw(canvas.current, size, shown, {
      scale,
      x: LOUPE / 2 - point.x * scale,
      y: LOUPE / 2 - point.y * scale,
    })
  })
  return (
    <div
      data-testid="loupe"
      className={`pointer-events-none absolute top-3 overflow-hidden rounded-full border-4 border-white bg-grid-strong shadow-black/30 shadow-lg ${left ? 'left-3' : 'right-3'}`}
      style={{ width: LOUPE + 8, height: LOUPE + 8 }}
    >
      <canvas ref={canvas} style={{ width: LOUPE, height: LOUPE }} />
      <svg aria-hidden="true" className="absolute inset-0" viewBox="-84 -84 168 168">
        <path d="M-84 0H-6M6 0H84M0 -84V-6M0 6V84" stroke="var(--color-accent)" strokeWidth="1.5" />
      </svg>
    </div>
  )
}

type Props = {
  label: string
  shown: Shown
  /** Point to enlarge. Without it there is no magnifier. */
  loupe?: Point
  cursor?: string
  /** Points are in pixels of the shown picture. Return true to follow the pointer. */
  onDown?: (point: Point, view: View) => void
  onMove?: (point: Point, view: View) => void
  onUp?: (point: Point, view: View) => void
  onLeave?: () => void
  onCancel?: () => void
  children?: (view: View, size: Size) => ReactNode
}

export function Stage({
  label,
  shown,
  loupe,
  cursor = 'crosshair',
  onDown,
  onMove,
  onUp,
  onLeave,
  onCancel,
  children,
}: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<Size>()
  const [zoom, setZoom] = useState(1)
  /** What is in the middle, as a share of the picture, so that turning it doesn't matter. */
  const [centre, setCentre] = useState<Point>({ x: 0.5, y: 0.5 })
  const panFrom = useRef<Point | undefined>(undefined)
  const pressed = useRef(false)

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    // Before the first picture is shown, so that not even a very quick click lands wrong.
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const fit = size
    ? Math.max(
        1e-4,
        Math.min(
          (size.width - 2 * PADDING) / shown.width,
          (size.height - 2 * PADDING) / shown.height,
        ),
      )
    : 1
  const viewFor = (factor: number, middle: Point): View => {
    const scale = fit * factor
    return {
      scale,
      x: (size?.width ?? 0) / 2 - middle.x * shown.width * scale,
      y: (size?.height ?? 0) / 2 - middle.y * shown.height * scale,
    }
  }
  const view = viewFor(zoom, centre)

  useLayoutEffect(() => {
    if (canvas.current && size) draw(canvas.current, size, shown, view)
  })

  const pixelAt = (event: { clientX: number; clientY: number }): Point => {
    const bounds = box.current?.getBoundingClientRect()
    return { x: event.clientX - (bounds?.left ?? 0), y: event.clientY - (bounds?.top ?? 0) }
  }
  const pointAt = (event: { clientX: number; clientY: number }): Point => {
    const pixel = pixelAt(event)
    return { x: (pixel.x - view.x) / view.scale, y: (pixel.y - view.y) / view.scale }
  }
  const moveCentre = (x: number, y: number) => setCentre({ x: clamp(x, 0, 1), y: clamp(y, 0, 1) })

  /** Zooms so that what is under `pixel` stays there. */
  const zoomAt = (pixel: Point, factor: number) => {
    if (!size) return
    const next = clamp(zoom * factor, 1, MAX_ZOOM)
    if (next === 1) moveCentre(0.5, 0.5)
    else {
      const change = 1 / view.scale - 1 / (fit * next)
      moveCentre(
        centre.x + ((pixel.x - size.width / 2) * change) / shown.width,
        centre.y + ((pixel.y - size.height / 2) * change) / shown.height,
      )
    }
    setZoom(next)
  }
  const wheel = useRef<(event: WheelEvent) => void>(undefined)
  wheel.current = (event) => {
    event.preventDefault()
    const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : 1)
    zoomAt(pixelAt(event), Math.exp(clamp(-pixels * 0.002, -0.5, 0.5)))
  }
  useEffect(() => {
    const element = box.current
    // React listens to wheel passively, which would let the page zoom too.
    const listen = (event: WheelEvent) => wheel.current?.(event)
    element?.addEventListener('wheel', listen, { passive: false })
    return () => element?.removeEventListener('wheel', listen)
  }, [])

  const zoomButton = (name: string, icon: ComponentProps<typeof Icon>['name'], run: () => void) => (
    <Button
      aria-label={t(`plan-import:zoom.${name}`)}
      title={t(`plan-import:zoom.${name}`)}
      className="px-2!"
      onClick={run}
    >
      <Icon name={icon} />
    </Button>
  )
  const middle = { x: (size?.width ?? 0) / 2, y: (size?.height ?? 0) / 2 }
  const loupeAt = loupe && toScreen(view, loupe)
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-grid-strong">
      <div
        ref={box}
        role="application"
        aria-label={label}
        className="absolute inset-0 touch-none select-none"
        style={{ cursor }}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (pressed.current || panFrom.current) return
          event.currentTarget.setPointerCapture(event.pointerId)
          if (event.button === 0) {
            pressed.current = true
            onDown?.(pointAt(event), view)
          } else panFrom.current = pixelAt(event)
        }}
        onPointerMove={(event) => {
          if (!panFrom.current) return onMove?.(pointAt(event), view)
          const pixel = pixelAt(event)
          moveCentre(
            centre.x - (pixel.x - panFrom.current.x) / view.scale / shown.width,
            centre.y - (pixel.y - panFrom.current.y) / view.scale / shown.height,
          )
          panFrom.current = pixel
        }}
        onPointerUp={(event) => {
          panFrom.current = undefined
          if (!pressed.current) return
          pressed.current = false
          onUp?.(pointAt(event), view)
        }}
        onPointerCancel={() => {
          panFrom.current = undefined
          pressed.current = false
          onCancel?.()
        }}
        onPointerLeave={() => onLeave?.()}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        {size && children?.(view, size)}
      </div>
      {loupe && loupeAt && size && (
        <Loupe shown={shown} point={loupe} view={view} left={loupeAt.x > size.width / 2} />
      )}
      <div className="absolute bottom-3 left-3 flex gap-1 rounded-xl bg-panel p-1 shadow-black/10 shadow-lg">
        {zoomButton('out', 'minus', () => zoomAt(middle, 1 / 1.5))}
        {zoomButton('in', 'plus', () => zoomAt(middle, 1.5))}
        {zoomButton('fit', 'fit', () => zoomAt(middle, 0))}
      </div>
    </div>
  )
}

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

/** The direction of an arrow key, ten times as far with Shift. */
export function arrowStep(event: { key: string; shiftKey: boolean }): Point | undefined {
  const arrow = ARROWS[event.key]
  const far = event.shiftKey ? 10 : 1
  return arrow && { x: arrow.x * far, y: arrow.y * far }
}

/** A point on the stage. The pointer drags it through the stage, the arrow keys move it here. */
export function Handle({
  label,
  at,
  round,
  onStep,
  onFocus,
  onBlur,
}: {
  label: string
  /** On the screen. */
  at: Point
  round?: boolean
  onStep: (by: Point) => void
  onFocus?: () => void
  onBlur?: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`-translate-x-1/2 -translate-y-1/2 absolute border-2 border-white shadow outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${round ? 'size-4 rounded-full bg-accent/60' : 'size-3.5 bg-accent'}`}
      style={{ left: at.x, top: at.y, cursor: 'inherit' }}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={(event) => {
        const step = arrowStep(event)
        if (!step) return
        event.preventDefault()
        onStep(step)
      }}
    />
  )
}
