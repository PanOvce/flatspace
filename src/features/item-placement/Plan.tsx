import { useEffect, useRef } from 'react'
import { type PlanLayerProps, toDegrees } from '@/contracts'
import { projectStore, SELECT_TOOL, selectionAt, useEditor, useLevel } from '@/core'
import { drops } from './placement'
import { turnDrag } from './rotate'

function point(svg: SVGSVGElement, event: MouseEvent) {
  const matrix = svg.getScreenCTM()
  return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
}

export function Plan({ mmPerPixel }: PlanLayerProps) {
  const ref = useRef<SVGGElement>(null)
  const cancel = useRef<(() => void) | undefined>(undefined)
  const { items } = useLevel()
  const { selection, toolId } = useEditor((state) => state)
  const first = selection[0]
  const id = selection.length === 1 && first?.kind === 'item' ? first.id : undefined
  const item = id && items[id]
  useEffect(() => {
    const svg = ref.current?.ownerSVGElement
    if (!svg) return
    const cleanup = drops(svg, (event, drag) => {
      const at = point(svg, event)
      if (!at) return
      const over = document
        .elementsFromPoint(event.clientX, event.clientY)
        .map(selectionAt)
        .find((entry) => entry && entry.id !== drag.id)
      return {
        point: { x: at.x, y: 0, z: at.y },
        ...(over &&
          (over.kind === 'item' || over.kind === 'wall' || over.kind === 'room') && { over }),
      }
    })
    return () => {
      cleanup()
      cancel.current?.()
    }
  }, [])
  const show =
    id && item && !item.locked && item.attachedTo?.kind !== 'wall' && toolId === SELECT_TOOL
  return (
    <g ref={ref}>
      {show && (
        <g
          transform={`translate(${item.position.x} ${item.position.z}) rotate(${-item.rotationY}) translate(0 ${-item.size.z / 2}) scale(${mmPerPixel})`}
        >
          <path d="M0 0V-26" stroke="var(--color-accent)" strokeWidth="2" pointerEvents="none" />
          <circle
            cy="-27"
            r="9"
            stroke="white"
            strokeWidth="2"
            fill="var(--color-accent)"
            cursor="grab"
            data-rotate={id}
            onPointerDown={(event) => {
              if (event.button !== 0 || projectStore.getState().busy) return
              event.stopPropagation()
              const svg = event.currentTarget.ownerSVGElement
              if (!svg) return
              event.currentTarget.setPointerCapture(event.pointerId)
              cancel.current = turnDrag(event.nativeEvent, id, (e) => {
                const p = point(svg, e)
                return p
                  ? toDegrees(Math.atan2(item.position.x - p.x, item.position.z - p.y))
                  : item.rotationY
              })
            }}
          />
        </g>
      )}
    </g>
  )
}
