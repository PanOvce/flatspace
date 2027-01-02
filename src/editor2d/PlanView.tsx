import {
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import type { PlanPointerEvent, Point } from '@/contracts'
import {
  editorStore,
  registries,
  SELECT_TOOL,
  selectionAt,
  service,
  useEditor,
  useLevel,
  useProject,
  useRegistry,
} from '@/core'
import { Button, Icon, useTouch } from '@/ui/controls'
import { currentLevel } from './current'
import { deleteSelection } from './delete-selection'
import { distance, middle } from './math'
import { fitView, pan, SNAP_PIXELS, viewport, wheelFactor, zoomAt } from './plan-view'
import { cornerAt } from './tools/select-tool'

const ZOOM_STEP = 1.3
/** A finger that moves less than this is a tap. */
const TAP_PIXELS = 10
const TYPING = 'input, textarea, select, [contenteditable], [role=dialog]'

/** Keeps the view fitted to the project that is open, and remembers how large it is. */
function usePlanSize(svg: React.RefObject<SVGSVGElement | null>) {
  const projectId = useProject((project) => project.id)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = svg.current
    if (!element) return
    const measure = () => {
      const { width, height } = element.getBoundingClientRect()
      if (!width || !height) return
      setSize({ width, height })
      const { size: before, origin, fitted, projectId: shown } = viewport.getState()
      viewport.setState({ size: { width, height } })
      // Also after a phone was turned, unless somebody chose what to look at.
      const resized = before?.width !== width || before.height !== height
      if (shown !== projectId || (resized && origin === fitted)) {
        fitView(currentLevel())
        viewport.setState({ projectId })
      }
    }
    // Before the plan is shown: WebKit tells its size only a fifth of a second later.
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [svg, projectId])
  return size
}

function useWheel(
  svg: React.RefObject<SVGSVGElement | null>,
  touches: React.RefObject<Map<number, Point>>,
) {
  useEffect(() => {
    const element = svg.current
    if (!element) return
    const pixel = (event: MouseEvent) => {
      const box = element.getBoundingClientRect()
      return { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    // React listens to wheel passively, which would let the page zoom too.
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      zoomAt(pixel(event), wheelFactor(event))
    }
    // Safari reports a trackpad pinch with its own events. On iPhones and iPads it also sends them
    // for two fingers on the screen, which the pointer events already handle.
    let scale = 1
    const pinch = (event: Event) => {
      event.preventDefault()
      const gesture = event as MouseEvent & { scale: number }
      if (event.type === 'gesturestart') scale = 1
      if (!touches.current.size) zoomAt(pixel(gesture), scale / gesture.scale)
      scale = gesture.scale
    }
    element.addEventListener('wheel', wheel, { passive: false })
    element.addEventListener('gesturestart', pinch)
    element.addEventListener('gesturechange', pinch)
    return () => {
      element.removeEventListener('wheel', wheel)
      element.removeEventListener('gesturestart', pinch)
      element.removeEventListener('gesturechange', pinch)
    }
  }, [svg, touches])
}

/** Space held pans, but still presses a button for someone who uses the keyboard. */
function useSpace() {
  const [held, setHeld] = useState(false)
  const overPlan = useRef(false)
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'Tab') overPlan.current = false
      if (event.key !== ' ' || !overPlan.current) return
      if (event.target instanceof Element && event.target.closest(TYPING)) return
      event.preventDefault()
      setHeld(true)
    }
    const up = (event: KeyboardEvent) => {
      if (event.key === ' ') setHeld(false)
    }
    const blur = () => setHeld(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])
  return { held, overPlan }
}

function useToolKeys(toolId: string) {
  // Runs when another tool is chosen and when the plan closes.
  useEffect(() => () => registries.tools.get(toolId)?.onCancel?.(), [toolId])
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest(TYPING)) return
      const used = () => {
        if (registries.tools.get(toolId)?.onKey?.(event)) return true
        if (event.key === 'Delete' || event.key === 'Backspace') return deleteSelection()
        if (event.key !== 'Escape') return false
        if (toolId === SELECT_TOOL) return false
        editorStore.setState({ toolId: SELECT_TOOL })
        return true
      }
      if (used()) event.preventDefault()
    }
    // Before the shortcuts of the page, so that a tool can use any key while it needs it.
    window.addEventListener('keydown', keydown, { capture: true })
    return () => window.removeEventListener('keydown', keydown, { capture: true })
  }, [toolId])
}

/** Whether a finger may move what it touches: something selected, or a corner of a selected wall. */
function isSelected(at: PlanPointerEvent) {
  const { selection } = editorStore.getState()
  const { target } = at
  // The neighbour may lie on top where two walls meet.
  const corner = cornerAt(at)
  const { walls } = currentLevel()
  return selection.some(({ kind, id }) => {
    const wall = kind === 'wall' ? walls[id] : undefined
    if (corner && (wall?.from === corner || wall?.to === corner)) return true
    // Rooms can't be moved, so they don't count.
    return kind !== 'room' && kind === target?.kind && id === target.id
  })
}

function ViewControls() {
  const { t } = useTranslation()
  const dimensions = useStore(viewport, (state) => state.dimensions)
  const zoom = (factor: number) => {
    const { size } = viewport.getState()
    if (size) zoomAt({ x: size.width / 2, y: size.height / 2 }, factor)
  }
  const button = (
    name: string,
    icon: ComponentProps<typeof Icon>['name'],
    onClick: () => void,
    active?: boolean,
  ) => (
    <Button
      aria-label={t(`editor2d:view.${name}`)}
      title={t(`editor2d:view.${name}`)}
      active={active}
      className="px-2!"
      onClick={onClick}
    >
      <Icon name={icon} />
    </Button>
  )
  return (
    <div className="absolute bottom-4 left-(--view-left) flex gap-1 rounded-2xl bg-panel p-1.5 shadow-black/10 shadow-lg">
      {button('out', 'minus', () => zoom(ZOOM_STEP))}
      {button('in', 'plus', () => zoom(1 / ZOOM_STEP))}
      {button('fit', 'fit', () => fitView(currentLevel()))}
      {button(
        'dimensions',
        'dimensions',
        () => viewport.setState(({ dimensions: shown }) => ({ dimensions: !shown })),
        dimensions,
      )}
    </div>
  )
}

export function PlanView() {
  const { t, i18n } = useTranslation()
  const touch = useTouch()
  const svg = useRef<SVGSVGElement>(null)
  const size = usePlanSize(svg)
  const { origin, mmPerPixel } = useStore(viewport)
  const level = useLevel()
  const layers = useRegistry('planLayers')
  const tools = useRegistry('tools')
  const toolId = useEditor((state) => state.toolId)
  const tool = tools.find(({ id }) => id === toolId)
  const space = useSpace()
  /** What the pressed pointer is doing. */
  const doing = useRef<'tool' | 'pan' | 'pinch' | 'tap' | undefined>(undefined)
  /** Where a finger came down that may become a tap. */
  const tapped = useRef<PlanPointerEvent | undefined>(undefined)
  const panFrom = useRef<Point>({ x: 0, y: 0 })
  const [panning, setPanning] = useState(false)
  const touches = useRef(new Map<number, Point>())
  useWheel(svg, touches)
  useToolKeys(toolId)

  function planEvent(event: ReactPointerEvent): PlanPointerEvent {
    const box = event.currentTarget.getBoundingClientRect()
    const point = {
      x: (origin?.x ?? 0) + (event.clientX - box.left) * mmPerPixel,
      y: (origin?.y ?? 0) + (event.clientY - box.top) * mmPerPixel,
    }
    return {
      point,
      snap: service('geometry').snap(level, point, { radius: SNAP_PIXELS * mmPerPixel }),
      // Not the event's own target, which is always the plan while the button is held.
      target: selectionAt(document.elementFromPoint(event.clientX, event.clientY)),
      mmPerPixel,
      shift: event.shiftKey,
      alt: event.altKey,
    }
  }

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    // Saves a value that is being typed before the click selects something else.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    event.currentTarget.setPointerCapture(event.pointerId)
    const pixel = { x: event.clientX, y: event.clientY }
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, pixel)
      if (touches.current.size === 2) {
        if (doing.current === 'tool') tool?.onCancel?.()
        doing.current = 'pinch'
        return
      }
    }
    if (doing.current) return
    if (event.button === 0 && !space.held) {
      const at = planEvent(event)
      panFrom.current = pixel
      // A finger looks around more often than it edits. It moves only what was tapped before.
      if (event.pointerType === 'touch' && toolId === SELECT_TOOL && !isSelected(at)) {
        doing.current = 'tap'
        tapped.current = at
        return
      }
      doing.current = 'tool'
      tool?.onDown?.(at)
    } else {
      doing.current = 'pan'
      setPanning(true)
      panFrom.current = pixel
    }
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    space.overPlan.current = true
    const pixel = { x: event.clientX, y: event.clientY }
    if (doing.current === 'tap') {
      if (distance(pixel, panFrom.current) < TAP_PIXELS) return
      doing.current = 'pan'
      setPanning(true)
    }
    if (doing.current === 'pinch') {
      const [a, b] = [...touches.current.values()]
      if (!touches.current.has(event.pointerId) || !a || !b) return
      touches.current.set(event.pointerId, pixel)
      const [c, d] = [...touches.current.values()]
      if (!c || !d) return
      const [was, is] = [middle(a, b), middle(c, d)]
      pan(is.x - was.x, is.y - was.y)
      const box = event.currentTarget.getBoundingClientRect()
      zoomAt({ x: is.x - box.left, y: is.y - box.top }, distance(a, b) / (distance(c, d) || 1))
    } else if (doing.current === 'pan') {
      pan(pixel.x - panFrom.current.x, pixel.y - panFrom.current.y)
      panFrom.current = pixel
    } else tool?.onMove?.(planEvent(event))
  }

  function onPointerUp(event: ReactPointerEvent<SVGSVGElement>, cancelled = false) {
    touches.current.delete(event.pointerId)
    if (doing.current === 'pinch') {
      const [left] = touches.current.values()
      if (touches.current.size > 1) return
      if (left) {
        // The finger that stays goes on moving the plan.
        doing.current = 'pan'
        panFrom.current = left
        return
      }
    }
    if (doing.current === 'tap' && tapped.current && !cancelled) {
      tool?.onDown?.(tapped.current)
      tool?.onUp?.(tapped.current)
    }
    if (doing.current === 'tool') {
      if (cancelled) tool?.onCancel?.()
      else tool?.onUp?.(planEvent(event))
    }
    doing.current = undefined
    setPanning(false)
  }

  const { x, y } = origin ?? { x: 0, y: 0 }
  const name = toolId.replace('editor2d.', '')
  const touchHint = `editor2d:touchHints.${name}`
  const hint = touch && i18n.exists(touchHint) ? touchHint : `editor2d:hints.${name}`
  return (
    <>
      <svg
        ref={svg}
        role="application"
        aria-label={t('editor2d:plan')}
        className="h-full w-full touch-none select-none bg-canvas"
        style={{ cursor: panning ? 'grabbing' : space.held ? 'grab' : tool?.cursor }}
        viewBox={`${x} ${y} ${size.width * mmPerPixel || 1} ${size.height * mmPerPixel || 1}`}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => onPointerUp(event)}
        onPointerCancel={(event) => onPointerUp(event, true)}
        onPointerLeave={() => {
          space.overPlan.current = false
        }}
      >
        {layers.map(({ id, Layer }) => (
          <Layer key={id} mmPerPixel={mmPerPixel} />
        ))}
        {tool?.Overlay && <tool.Overlay mmPerPixel={mmPerPixel} />}
      </svg>
      <ViewControls />
      {i18n.exists(hint) && (
        <p className="-translate-x-1/2 fs-hint pointer-events-none absolute bottom-18 left-1/2 whitespace-nowrap rounded-xl bg-panel px-4 py-2 text-xs shadow-black/10 shadow-lg">
          {t(hint)}
        </p>
      )}
    </>
  )
}
