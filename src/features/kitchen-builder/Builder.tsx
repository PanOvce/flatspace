import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlanLayerProps } from '@/contracts'
import { activeLevel, newId, projectStore, registries, select, useLevel, useProject } from '@/core'
import { Button, Input, Select } from '@/ui/controls'
import { change, close, type Design, keyOf, pickWall, useBuilder, useDesign } from './draft'
import { exchange, kindOf, piecesOf } from './existing'

const MM_PER_CM = 10
const appliances = ['sink', 'hob', 'oven', 'fridge'] as const

/** In the Furnish tab, for a new kitchen. */
export function Builder() {
  const { t } = useTranslation('kitchen-builder')
  const open = useBuilder((state) => state.open && !state.groupId)
  const rooms = Object.keys(useLevel().rooms).length
  if (!rooms) return <p>{t('empty')}</p>
  if (!open)
    return (
      <Button
        onClick={() => {
          close()
          useBuilder.setState({ open: true })
        }}
      >
        {t('start')}
      </Button>
    )
  return <Form />
}

/** Puts a new kitchen in the flat, or exchanges the one that is changed. */
function build({ items }: Design, existing: string | undefined) {
  const groupId = existing ?? items[0]?.groupId
  if (!groupId) return
  projectStore.edit(`kitchen-builder:${existing ? 'update' : 'place'}`, (level) => {
    if (existing) exchange(level, existing, items)
    else for (const item of items) level.items[newId()] = item
  })
  close()
  const level = activeLevel(projectStore.getState().project)
  select(...piecesOf(level, groupId).map(([id]) => ({ kind: 'item' as const, id })))
}

export function Form() {
  const { t } = useTranslation('kitchen-builder')
  const root = useRef<HTMLDivElement>(null)
  const project = useProject((p) => p)
  const groupId = useBuilder((state) => state.groupId)
  const now = useDesign()
  // The tab or shelf with this panel can be hidden. Then the plan doesn't show the design either.
  useEffect(() => {
    if (!root.current) return
    const observer = new IntersectionObserver((entries) => {
      const shown = entries.at(-1)?.isIntersecting ?? false
      if (useBuilder.getState().shown !== shown) useBuilder.setState({ shown })
    })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])
  if (!now) return null
  const { spans, draft, runs, items, problems, conflict } = now
  return (
    <div ref={root} className="grid gap-3">
      <Select
        aria-label={t('room')}
        value={now.roomId}
        onChange={(e) => useBuilder.setState({ roomId: e.target.value, draft: undefined })}
      >
        {Object.entries(activeLevel(project).rooms).map(([key, room], i) => (
          <option key={key} value={key}>
            {room.name || t('room-list:unnamed', { number: i + 1 })}
          </option>
        ))}
      </Select>
      <Picture now={now} />
      <p className="text-xs text-dim">{t('pick')}</p>
      <label>
        <input
          type="checkbox"
          checked={draft.corner}
          onChange={(e) =>
            e.target.checked
              ? pickWall(project, now, keyOf(draft.first), true)
              : change(now, { corner: false })
          }
        />{' '}
        {t('corner')}
      </label>
      {runs.map((run, i) => {
        const which = i ? 'second' : 'first'
        return (
          <fieldset key={which} className="grid grid-cols-2 gap-2">
            <legend>{t(which)}</legend>
            <Select
              aria-label={t(which)}
              className="col-span-2"
              value={keyOf(run)}
              onChange={(e) => {
                const wall = spans.find((s) => keyOf(s) === e.target.value)
                if (i) change(now, { second: wall })
                else if (wall) change(now, { first: wall })
              }}
            >
              {spans.map((s, n) => (
                <option key={keyOf(s)} value={keyOf(s)}>
                  {t('wall', { n: n + 1, length: Math.round(s.end / MM_PER_CM) })}
                </option>
              ))}
            </Select>
            {(['start', 'end'] as const).map((k) => (
              <label key={k}>
                {t(k === 'start' ? 'from' : 'to')}
                <Input
                  className="w-full"
                  type="number"
                  min="0"
                  step="any"
                  value={Number.isFinite(run[k]) ? Math.round(run[k]) / MM_PER_CM : ''}
                  onChange={(e) =>
                    change(now, { [which]: { ...run, [k]: e.target.valueAsNumber * MM_PER_CM } })
                  }
                />
              </label>
            ))}
          </fieldset>
        )
      })}
      <div className="grid grid-cols-2 gap-2">
        {appliances.map((a) => (
          <label key={a}>
            <input
              type="checkbox"
              checked={draft.appliances.includes(a)}
              onChange={(e) =>
                change(now, {
                  appliances: e.target.checked
                    ? [...draft.appliances, a]
                    : draft.appliances.filter((v) => v !== a),
                })
              }
            />{' '}
            {t(`kitchen:${a}`)}
          </label>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={draft.upper}
          onChange={(e) => change(now, { upper: e.target.checked })}
        />{' '}
        {t('units')}
      </label>
      <p className="text-xs text-dim">{t('note')}</p>
      {conflict && (
        <p role="alert" className="text-danger">
          {t('conflict')}
        </p>
      )}
      <p role="status">
        {problems.length
          ? problems.map((p) => t(p)).join(' ')
          : t('count', { count: items.length })}
      </p>
      <Button look="main" disabled={!items.length} onClick={() => build(now, groupId)}>
        {t(groupId ? 'update' : 'place')}
      </Button>
      <Button onClick={close}>{t(groupId ? 'cancel' : 'close')}</Button>
    </div>
  )
}

function Pieces({ now, line }: { now: Design; line: number }) {
  return now.items.map((item) => {
    const type = item.source.kind === 'catalogue' ? item.source.typeId : ''
    const View = registries.itemTypes.get(type)?.Symbol
    return (
      <g
        key={JSON.stringify([item.position, item.source, item.size])}
        data-piece
        transform={`translate(${item.position.x} ${item.position.z}) rotate(${-item.rotationY})`}
        stroke="var(--color-accent)"
        strokeWidth={line}
      >
        <rect
          x={-item.size.x / 2}
          y={-item.size.z / 2}
          width={item.size.x}
          height={item.size.z}
          // Upper cabinets hang above the sink and the hob.
          fill={kindOf(item) === 'wall' ? 'none' : 'var(--color-soft)'}
          stroke={View ? 'none' : undefined}
        />
        {View && <View item={item} selected={false} />}
      </g>
    )
  })
}

/** The walls of the room with their numbers. A click chooses one. */
function Walls({ now, unit }: { now: Design; unit: number }) {
  const project = useProject((p) => p)
  const { walls, openings } = activeLevel(project)
  const chosen = new Set(now.runs.map(keyOf))
  return now.spans.map(({ ends: [a, b], ...span }, i) => {
    const key = keyOf(span)
    const color = chosen.has(key) ? 'var(--color-accent)' : 'var(--color-low-wall)'
    // Both sides of a wall that stands free: each number on its own side.
    const both = now.spans.some((other) => other.wallId === span.wallId && other.side !== span.side)
    const length = span.end || 1
    const aside = both ? (span.side === 'right' ? 1 : -1) * 1.1 * unit : 0
    const x = (a.x + b.x) / 2 - ((b.y - a.y) / length) * aside
    const y = (a.y + b.y) / 2 + ((b.x - a.x) / length) * aside
    const at = (distance: number) => ({
      x: a.x + ((b.x - a.x) * distance) / length,
      y: a.y + ((b.y - a.y) * distance) / length,
    })
    return (
      <g
        key={key}
        data-kitchen-wall={i + 1}
        style={{ cursor: 'pointer' }}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.stopPropagation()
          pickWall(project, now, key)
        }}
      >
        <line
          {...{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }}
          stroke={color}
          strokeWidth={Math.max(unit / 3, walls[span.wallId]?.thickness ?? 0)}
        />
        {Object.entries(openings).map(([id, { wallId, offset, width }]) => {
          if (wallId !== span.wallId) return null
          const [from, to] = [at(offset), at(offset + width)]
          return (
            <line
              key={id}
              {...{ x1: from.x, y1: from.y, x2: to.x, y2: to.y }}
              stroke="var(--color-panel)"
              strokeWidth={unit / 4}
            />
          )
        })}
        {/* Easier to hit than the wall. */}
        <line
          {...{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }}
          stroke="transparent"
          strokeWidth={unit * 2}
        />
        <circle cx={x} cy={y} r={unit} fill={color} stroke="white" strokeWidth={unit / 8} />
        <text
          x={x}
          y={y}
          fill="white"
          fontSize={unit * 1.3}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {i + 1}
        </text>
      </g>
    )
  })
}

function Picture({ now }: { now: Design }) {
  const { t } = useTranslation('kitchen-builder')
  const points = now.spans.flatMap(({ ends }) => ends)
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const x = Math.min(...xs),
    y = Math.min(...ys)
  const w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const unit = Math.max(w, h) / 20
  return (
    <svg
      role="img"
      aria-label={t('preview')}
      className="h-52 w-full"
      viewBox={[x - 1.5 * unit, y - 1.5 * unit, w + 3 * unit, h + 3 * unit].join(' ')}
    >
      <Pieces now={now} line={unit / 16} />
      <Walls now={now} unit={unit} />
    </svg>
  )
}

/** The same in the plan, at its real place. */
export function PlanPreview({ mmPerPixel }: PlanLayerProps) {
  const visible = useBuilder((state) => state.open && state.shown)
  return visible ? <Preview mmPerPixel={mmPerPixel} /> : null
}
function Preview({ mmPerPixel }: PlanLayerProps) {
  const now = useDesign()
  if (!now) return null
  return (
    <g data-kitchen-preview>
      <g pointerEvents="none" opacity={0.85}>
        <Pieces now={now} line={mmPerPixel} />
      </g>
      <Walls now={now} unit={11 * mmPerPixel} />
    </g>
  )
}
