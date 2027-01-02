/** Moving and turning the picture with the pointer, on top of everything else in the plan. */
import { type PointerEvent, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import type { PlanLayerProps, Point } from '@/contracts'
import { editorStore, projectStore, SELECT_TOOL, useLevel, useProject } from '@/core'
import { adjusting, usePictureSize } from './picture-size'
import { corners, type Size, untouched } from './preparation'
import { arrowStep } from './Stage'
import { apply } from './transform'
import { changedAround, pixelToPlan, type Underlay } from './underlay'

const stop = () => adjusting.setState({ on: false })

/** The plan reacts to clicks everywhere, so this covers far more than can be seen: 2 km. */
const EVERYWHERE = 2_000_000
const HANDLE_PIXELS = 36
const ARROW_MM = 10
/** Turning holds on to right angles this near, in degrees. Alt switches that off. */
const HOLD = 1.5

function planPoint(event: PointerEvent<SVGGElement>): Point {
  const matrix = event.currentTarget.ownerSVGElement?.getScreenCTM()
  const point = new DOMPoint(event.clientX, event.clientY)
  return matrix ? point.matrixTransform(matrix.inverse()) : point
}

function Adjust({
  underlay,
  size,
  mmPerPixel,
}: {
  underlay: Underlay
  size: Size
  mmPerPixel: number
}) {
  const { t } = useTranslation()
  const drag = useRef<{
    kind: 'move' | 'turn'
    from: Point
    start: Underlay
    gesture: ReturnType<typeof projectStore.beginGesture>
  }>(undefined)

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('input, [role=dialog]')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        drag.current?.gesture.cancel()
        drag.current = undefined
        stop()
      }
      const step = arrowStep(event)
      if (!step || drag.current) return
      event.preventDefault()
      projectStore.edit(
        'plan-import:edits.move',
        (level) => {
          if (!level.underlay) return
          level.underlay.offset.x += step.x * ARROW_MM
          level.underlay.offset.y += step.y * ARROW_MM
        },
        { mergeKey: 'plan-import.move' },
      )
    }
    window.addEventListener('keydown', keydown, { capture: true })
    return () => {
      window.removeEventListener('keydown', keydown, { capture: true })
      drag.current?.gesture.cancel()
    }
  }, [])

  const toPlan = pixelToPlan(underlay)
  const outline = corners(untouched(size).crop).map((corner) => apply(toPlan, corner))
  const middle = { x: size.width / 2, y: size.height / 2 }
  const centre = apply(toPlan, middle)
  const top = apply(toPlan, { x: size.width / 2, y: 0 })
  const far = Math.hypot(top.x - centre.x, top.y - centre.y) || 1
  const reach = 1 + (HANDLE_PIXELS * mmPerPixel) / far
  const handle = {
    x: centre.x + (top.x - centre.x) * reach,
    y: centre.y + (top.y - centre.y) * reach,
  }

  const begin = (kind: 'move' | 'turn') => (event: PointerEvent<SVGGElement>) => {
    // The other buttons still move the view.
    if (event.button !== 0) return
    event.stopPropagation()
    if (drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      kind,
      from: planPoint(event),
      start: underlay,
      gesture: projectStore.beginGesture(`plan-import:edits.${kind}`),
    }
  }
  const move = (event: PointerEvent<SVGGElement>) => {
    if (!drag.current) return
    event.stopPropagation()
    const { kind, from, start, gesture } = drag.current
    const to = planPoint(event)
    if (kind === 'move') {
      const offset = { x: start.offset.x + to.x - from.x, y: start.offset.y + to.y - from.y }
      gesture.update((level) => {
        if (level.underlay) level.underlay.offset = offset
      })
      return
    }
    const centre = apply(pixelToPlan(start), middle)
    const direction = (point: Point) =>
      (Math.atan2(point.y - centre.y, point.x - centre.x) * 180) / Math.PI
    let rotation = start.rotation + direction(from) - direction(to)
    const right = Math.round(rotation / 90) * 90
    if (event.shiftKey) rotation = Math.round(rotation / 15) * 15
    else if (!event.altKey && Math.abs(rotation - right) < HOLD) rotation = right
    gesture.update((level) => {
      level.underlay = changedAround(start, middle, { rotation })
    })
  }
  const end = (keep: boolean) => (event: PointerEvent<SVGGElement>) => {
    if (!drag.current) return
    event.stopPropagation()
    const { gesture } = drag.current
    drag.current = undefined
    if (keep) gesture.commit()
    else gesture.cancel()
  }
  const handlers = (kind: 'move' | 'turn') => ({
    onPointerDown: begin(kind),
    onPointerMove: move,
    onPointerUp: end(true),
    onPointerCancel: end(false),
  })
  const points = outline.map(({ x, y }) => `${x},${y}`).join(' ')
  const line = { stroke: 'var(--color-accent)', strokeWidth: 2 * mmPerPixel }
  return (
    <>
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: a drag area, like the plan itself */}
      <g
        role="application"
        aria-label={t('plan-import:adjust.move')}
        style={{ cursor: 'move' }}
        {...handlers('move')}
      >
        <rect
          x={centre.x - EVERYWHERE / 2}
          y={centre.y - EVERYWHERE / 2}
          width={EVERYWHERE}
          height={EVERYWHERE}
          fill="transparent"
        />
        <polygon points={points} fill="none" {...line} strokeDasharray={`${8 * mmPerPixel}`} />
      </g>
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: a drag area, like the plan itself */}
      <g
        role="application"
        aria-label={t('plan-import:adjust.turn')}
        style={{ cursor: 'grab' }}
        {...handlers('turn')}
      >
        <line x1={top.x} y1={top.y} x2={handle.x} y2={handle.y} {...line} />
        <circle
          cx={handle.x}
          cy={handle.y}
          r={9 * mmPerPixel}
          fill="var(--color-panel)"
          {...line}
        />
      </g>
    </>
  )
}

export function AdjustLayer({ mmPerPixel }: PlanLayerProps) {
  const { on } = useStore(adjusting)
  const { underlay } = useLevel()
  const size = usePictureSize(on ? underlay?.assetId : undefined)
  const missing = !underlay || !!underlay.hidden
  useEffect(() => {
    if (missing) stop()
  }, [missing])
  const projectId = useProject((project) => project.id)
  // biome-ignore lint/correctness/useExhaustiveDependencies: ends when another project is opened
  useEffect(() => stop, [projectId])
  useEffect(() => {
    const unsubscribe = editorStore.subscribe(({ toolId }) => {
      if (toolId !== SELECT_TOOL) stop()
    })
    // The plan closes when the 3D view opens.
    return () => {
      unsubscribe()
      stop()
    }
  }, [])
  if (!on || missing || !size) return null
  return <Adjust underlay={underlay} size={size} mmPerPixel={mmPerPixel} />
}
