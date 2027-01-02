import { type PointerEvent, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlanLayerProps, Point } from '@/contracts'
import { editorStore, projectStore, SELECT_TOOL, useEditor, useLevel, useProject } from '@/core'
import { Button, Icon, Input, useTouch } from '@/ui/controls'
import { addWalls, cancel, correct, detect, removeCurrent, useReview } from './session'

export function ReviewPanel() {
  const { t } = useTranslation()
  const touch = useTouch()
  const { underlay } = useLevel()
  const { status, walls, index } = useReview()
  const current = walls[index]
  const tool = useEditor((state) => state.toolId)
  // A copy of a project has the same picture in the same place.
  const projectId = useProject((project) => project.id)
  const { assetId, rotation, offset, mmPerPixel } = underlay ?? {}
  // Discard stale geometry on recalibration, but keep it across opacity changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these values identify the calibrated picture
  useEffect(() => cancel, [projectId, assetId, rotation, offset?.x, offset?.y, mmPerPixel])
  useEffect(() => {
    if (tool !== SELECT_TOOL) cancel()
  }, [tool])
  useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [])
  if (!underlay) return null
  const count = (kind: string) =>
    walls.flatMap((wall) => wall.openings).filter((opening) => opening.kind === kind).length
  function accept(all: boolean) {
    if (!current || projectStore.getState().busy) return
    projectStore.edit('wall-review:edit', (level, project) =>
      addWalls(level, all ? walls : [current], project.defaults.wallHeight),
    )
    if (all) cancel()
    else removeCurrent()
  }
  return (
    <div className="flex flex-col gap-2">
      {current ? (
        <>
          <div className="flex items-center justify-between">
            <Button
              aria-label={t('wall-review:previous')}
              onClick={() =>
                useReview.setState({ index: (index + walls.length - 1) % walls.length })
              }
            >
              <Icon name="previous" />
            </Button>
            <span aria-live="polite">
              {t('wall-review:position', { current: index + 1, total: walls.length })}
            </span>
            <Button
              aria-label={t('wall-review:next')}
              onClick={() => useReview.setState({ index: (index + 1) % walls.length })}
            >
              <Icon name="next" />
            </Button>
          </div>
          <p className="text-xs">
            {t('wall-review:openings', {
              doors: count('door'),
              windows: count('window'),
              others: count('opening'),
            })}
          </p>
          <p className="text-dim text-xs">
            {t(touch ? 'wall-review:touchHint' : 'wall-review:hint')}
          </p>
          <label className="flex items-center justify-between">
            {t('wall-review:thickness')}
            <Input
              key={`${walls.length}-${index}`}
              type="number"
              min="1"
              step="any"
              className="w-20"
              defaultValue={Number(current.thickness.toFixed(2))}
              onChange={(event) => {
                const thickness = event.target.valueAsNumber
                if (thickness >= 1 && Number.isFinite(thickness)) correct({ thickness })
              }}
              onBlur={(event) => {
                event.target.value = String(Number(current.thickness.toFixed(2)))
              }}
            />
          </label>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => accept(false)}>
              {t('wall-review:accept')}
            </Button>
            <Button className="flex-1" onClick={removeCurrent}>
              {t('wall-review:reject')}
            </Button>
          </div>
          {walls.length > 1 && (
            <Button look="main" onClick={() => accept(true)}>
              {t('wall-review:all', { count: walls.length })}
            </Button>
          )}
        </>
      ) : (
        <>
          <p role="status" className="text-dim text-xs">
            {t(`wall-review:${status}`)}
          </p>
          {status !== 'busy' && (
            <Button
              onClick={() => {
                editorStore.setState({ toolId: SELECT_TOOL })
                void detect(underlay)
              }}
            >
              {t('wall-review:detect')}
            </Button>
          )}
        </>
      )}
      {(current || status === 'busy') && (
        <Button onClick={cancel}>{t('wall-review:cancel')}</Button>
      )}
    </div>
  )
}

type End = 'from' | 'to'
export function ReviewLayer({ mmPerPixel: mm }: PlanLayerProps) {
  const { walls, index } = useReview()
  const drag = useRef<{ end: End; start: Point; pointer: number } | null>(null)
  const current = walls[index]
  if (!current) return null
  const move = (event: PointerEvent<SVGCircleElement>) => {
    const matrix = event.currentTarget.getScreenCTM()
    if (!matrix || drag.current?.pointer !== event.pointerId) return
    event.stopPropagation()
    const { end } = drag.current
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    let target = { x, y }
    let radius = event.altKey ? 0 : 10 * mm
    for (const wall of walls) {
      if (wall === current) continue
      for (const point of [wall.from, wall.to]) {
        const distance = Math.hypot(point.x - x, point.y - y)
        if (distance < radius) {
          target = point
          radius = distance
        }
      }
    }
    const other = end === 'from' ? current.to : current.from
    if (Math.hypot(target.x - other.x, target.y - other.y) > 1) correct({ [end]: target })
  }
  return (
    <g>
      {walls.map(({ id, from, to, thickness, openings }, i) => {
        const coords = { x1: from.x, y1: from.y, x2: to.x, y2: to.y }
        const color = i === index ? 'var(--color-accent)' : 'var(--color-suggestion)'
        return (
          <g
            key={id}
            data-suggestion={i}
            stroke={color}
            style={{ cursor: 'pointer' }}
            onPointerDown={(event) => {
              if (event.button === 0) {
                event.stopPropagation()
                useReview.setState({ index: i })
              }
            }}
          >
            <line {...coords} strokeWidth={thickness} strokeOpacity={0.45} />
            {openings.map(({ kind, from, to }) => (
              <line
                key={`${from.x} ${from.y}`}
                data-gap={kind}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={kind === 'window' ? 'var(--color-glass)' : 'var(--color-panel)'}
                strokeWidth={thickness}
              />
            ))}
            <line
              {...coords}
              strokeWidth={mm * 3}
              strokeDasharray={i === index ? undefined : 7 * mm}
            />
            <line {...coords} strokeWidth={14 * mm} stroke="transparent" />
          </g>
        )
      })}
      {(['from', 'to'] as const).map((end) => (
        <circle
          key={end}
          data-end={end}
          cx={current[end].x}
          cy={current[end].y}
          r={7 * mm}
          fill="white"
          stroke="var(--color-accent)"
          strokeWidth={2 * mm}
          style={{ cursor: 'grab' }}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.stopPropagation()
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { end, start: current[end], pointer: event.pointerId }
          }}
          onPointerMove={move}
          onPointerUp={(event) => {
            event.stopPropagation()
            drag.current = null
          }}
          onPointerCancel={() => {
            if (drag.current) correct({ [end]: drag.current.start })
            drag.current = null
          }}
        />
      ))}
    </g>
  )
}
