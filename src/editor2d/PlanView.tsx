import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import type { PlanPointerEvent } from '@/contracts'
import {
  activeLevel,
  editorStore,
  projectStore,
  registries,
  SELECT_TOOL,
  selectionAt,
  service,
  useEditor,
  useLevel,
  useRegistry,
} from '@/core'
import { pan, showLevel, viewport, zoomAt } from './plan-view'

const SNAP_PIXELS = 12

export function PlanView() {
  const { t } = useTranslation()
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const { origin, mmPerPixel } = useStore(viewport)
  const level = useLevel()
  const layers = useRegistry('planLayers')
  const tools = useRegistry('tools')
  const toolId = useEditor((state) => state.toolId)
  const tool = tools.find(({ id }) => id === toolId)
  const panFrom = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const element = svg.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const { width, height } = element.getBoundingClientRect()
      if (!width || !height) return
      setSize({ width, height })
      if (!viewport.getState().origin) {
        const { project } = projectStore.getState()
        showLevel(activeLevel(project), width, height)
      }
    })
    observer.observe(element)
    // React listens to wheel passively, which would let the page zoom too.
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const box = element.getBoundingClientRect()
      const pixel = { x: event.clientX - box.left, y: event.clientY - box.top }
      zoomAt(pixel, Math.exp(event.deltaY * 0.0015))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', wheel)
    }
  }, [])

  // Runs when another tool is chosen and when the plan closes.
  useEffect(() => () => registries.tools.get(toolId)?.onCancel?.(), [toolId])

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('input, textarea')) return
      if (registries.tools.get(toolId)?.onKey?.(event)) event.preventDefault()
      else if (event.key === 'Escape') editorStore.setState({ toolId: SELECT_TOOL })
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [toolId])

  function planEvent(event: ReactPointerEvent, target: EventTarget | null): PlanPointerEvent {
    const box = event.currentTarget.getBoundingClientRect()
    const point = {
      x: (origin?.x ?? 0) + (event.clientX - box.left) * mmPerPixel,
      y: (origin?.y ?? 0) + (event.clientY - box.top) * mmPerPixel,
    }
    return {
      point,
      snap: service('geometry').snap(level, point, { radius: SNAP_PIXELS * mmPerPixel }),
      target: selectionAt(target),
      mmPerPixel,
      shift: event.shiftKey,
      alt: event.altKey,
    }
  }

  const { x, y } = origin ?? { x: 0, y: 0 }
  return (
    <svg
      ref={svg}
      role="application"
      aria-label={t('editor2d:plan')}
      className="h-full w-full touch-none select-none bg-[#f3f1eb]"
      style={{ cursor: tool?.cursor }}
      viewBox={`${x} ${y} ${size.width * mmPerPixel || 1} ${size.height * mmPerPixel || 1}`}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        if (event.button === 0) tool?.onDown?.(planEvent(event, event.target))
        else panFrom.current = { x: event.clientX, y: event.clientY }
      }}
      onPointerMove={(event) => {
        if (panFrom.current) {
          pan(event.clientX - panFrom.current.x, event.clientY - panFrom.current.y)
          panFrom.current = { x: event.clientX, y: event.clientY }
          return
        }
        const under = document.elementFromPoint(event.clientX, event.clientY)
        tool?.onMove?.(planEvent(event, under))
      }}
      onPointerUp={(event) => {
        if (panFrom.current) panFrom.current = null
        else tool?.onUp?.(planEvent(event, event.target))
      }}
    >
      {layers.map(({ id, Layer }) => (
        <Layer key={id} mmPerPixel={mmPerPixel} />
      ))}
      {tool?.Overlay && <tool.Overlay mmPerPixel={mmPerPixel} />}
    </svg>
  )
}
