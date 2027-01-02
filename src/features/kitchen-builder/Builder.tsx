import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { KitchenRequest } from '@/contracts'
import { activeLevel, newId, projectStore, select, service, useProject } from '@/core'
import { Button, Input, Select } from '@/ui/controls'

type Run = KitchenRequest['runs'][number]
/** A wall that stands free in the room has both its sides in the list. */
const keyOf = ({ wallId, side }: Pick<Run, 'wallId' | 'side'>) => `${wallId}:${side}`
const appliances = ['sink', 'hob', 'oven', 'fridge'] as const
export function Builder() {
  const { t } = useTranslation('kitchen-builder')
  const [open, setOpen] = useState(false)
  const project = useProject((p) => p)
  const rooms = Object.entries(activeLevel(project).rooms)
  const [id, choose] = useState('')
  const room = rooms.find(([key]) => key === id) ?? rooms[0]
  if (!room) return <p>{t('empty')}</p>
  if (!open) return <Button onClick={() => setOpen(true)}>{t('start')}</Button>
  return (
    <div className="grid gap-3">
      <Select aria-label={t('room')} value={room[0]} onChange={(e) => choose(e.target.value)}>
        {rooms.map(([key, r], i) => (
          <option key={key} value={key}>
            {r.name || t('room-list:unnamed', { number: i + 1 })}
          </option>
        ))}
      </Select>
      <Runs
        key={JSON.stringify([project.id, room[0], room[1].wallSides])}
        sides={room[1].wallSides}
        close={() => setOpen(false)}
      />
      <Button onClick={() => setOpen(false)}>{t('close')}</Button>
    </div>
  )
}
function Runs({ sides, close }: { sides: Pick<Run, 'wallId' | 'side'>[]; close: () => void }) {
  const { t } = useTranslation('kitchen-builder')
  const project = useProject((p) => p)
  const level = activeLevel(project)
  const shapes = service('geometry').wallShapes(level, project.defaults)
  const spans = sides.map((s) => ({ ...s, start: 0, end: shapes[s.wallId]?.length ?? 0 }))
  const [first, setFirst] = useState(spans[0])
  const [second, setSecond] = useState(spans[1])
  const [corner, setCorner] = useState(false)
  const [upper, setUpper] = useState(true)
  const [chosen, setChosen] = useState<KitchenRequest['appliances']>(['sink', 'hob', 'oven'])
  if (!first) return null
  const runs = corner && second ? [first, second] : [first]
  const result = service('kitchen').layout({
    level,
    defaults: project.defaults,
    runs,
    wallUnits: upper,
    appliances: chosen,
  })
  // Compare each proposed piece only with the existing scene.
  const probe = newId()
  const conflict = result.items.some(
    (item) =>
      service('placement').overlaps(
        { ...level, items: { ...level.items, [probe]: item } },
        project.defaults,
        probe,
      ).length > 0,
  )
  const points = sides.flatMap((s) => shapes[s.wallId]?.ends ?? [])
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const x = Math.min(...xs),
    y = Math.min(...ys)
  const w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const unit = Math.max(w, h) / 18
  function place() {
    const id = newId()
    projectStore.edit('kitchen-builder:place', (draft) => {
      result.items.forEach((item, i) => {
        draft.items[i ? newId() : id] = item
      })
    })
    select({ kind: 'item', id })
    close()
  }
  return (
    <>
      <svg
        role="img"
        aria-label={t('preview')}
        className="w-full h-36"
        viewBox={[x - unit, y - unit, w + 2 * unit, h + 2 * unit].join(' ')}
      >
        {result.items.map((item) => (
          <rect
            key={JSON.stringify([item.position, item.source, item.size])}
            transform={`translate(${item.position.x} ${item.position.z}) rotate(${-item.rotationY})`}
            x={-item.size.x / 2}
            y={-item.size.z / 2}
            width={item.size.x}
            height={item.size.z}
            fill="var(--color-soft)"
            stroke="var(--color-accent)"
            strokeWidth={unit / 16}
          />
        ))}
        {spans.map((s, i) => {
          const ends = shapes[s.wallId]?.ends
          if (!ends) return null
          const [a, b] = ends
          return (
            <g key={keyOf(s)}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={
                  runs.some((r) => keyOf(r) === keyOf(s))
                    ? 'var(--color-accent)'
                    : 'var(--color-low-wall)'
                }
                strokeWidth={unit / 4}
              />
              <text
                x={(a.x + b.x) / 2}
                y={(a.y + b.y) / 2}
                fontSize={unit * 1.6}
                textAnchor="middle"
                dominantBaseline="central"
                stroke="white"
                strokeWidth={unit / 4}
                paintOrder="stroke"
              >
                {i + 1}
              </text>
            </g>
          )
        })}
      </svg>
      <label>
        <input type="checkbox" checked={corner} onChange={(e) => setCorner(e.target.checked)} />{' '}
        {t('corner')}
      </label>
      {runs.map((run, i) => {
        const change = i ? setSecond : setFirst
        return (
          <fieldset key={i ? 'b' : 'a'} className="grid grid-cols-2 gap-2">
            <legend>{t(i ? 'b' : 'a')}</legend>
            <Select
              aria-label={t(i ? 'b' : 'a')}
              className="col-span-2"
              value={keyOf(run)}
              onChange={(e) => change(spans.find((s) => keyOf(s) === e.target.value))}
            >
              {spans.map((s, n) => (
                <option key={keyOf(s)} value={keyOf(s)}>
                  {t('wall', { n: n + 1, length: Math.round(s.end) })}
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
                  value={Number.isFinite(run[k]) ? run[k] : ''}
                  onChange={(e) => change({ ...run, [k]: e.target.valueAsNumber })}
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
              checked={chosen.includes(a)}
              onChange={(e) =>
                setChosen(e.target.checked ? [...chosen, a] : chosen.filter((v) => v !== a))
              }
            />{' '}
            {t(`kitchen:${a}`)}
          </label>
        ))}
      </div>
      <label>
        <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />{' '}
        {t('units')}
      </label>
      <p className="text-xs text-dim">{t('note')}</p>
      {conflict && (
        <p role="alert" className="text-danger">
          {t('conflict')}
        </p>
      )}
      <p role="status">
        {result.problems.length
          ? result.problems.map((p) => t(p)).join(' ')
          : t('count', { count: result.items.length })}
      </p>
      <Button look="main" disabled={!result.items.length} onClick={place}>
        {t('place')}
      </Button>
    </>
  )
}
