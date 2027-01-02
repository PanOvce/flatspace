import { useTranslation } from 'react-i18next'
import type { Level, PartFinish, Selection, SurfaceFinish, WallShape } from '@/contracts'
import {
  defaultCeilingFinish,
  defaultFloorFinish,
  defaultWallFinish,
  projectStore,
  select,
  service,
  useLevel,
  useProject,
} from '@/core'
import { Button } from '@/ui/controls'

type WallTarget = Extract<Selection, { kind: 'wall' }> & { zone?: number }
type Target = WallTarget | Extract<Selection, { kind: 'room' | 'column' }>
function surface(level: Level, target: Target) {
  const { id } = target
  switch (target.kind) {
    case 'wall':
      return level.walls[id]?.[target.side ?? 'left']
    case 'room':
      return level.rooms[id]?.[target.surface ?? 'floor']
    case 'column':
      return level.columns[id]?.finish
  }
}

type Zone = SurfaceFinish['zones'][number]
function Bounds({
  zone,
  shape,
  change,
}: {
  zone: Zone
  shape: WallShape
  change: (next: Zone) => void
}) {
  const { t } = useTranslation()
  const { x, y } = zone.from
  const width = zone.to.x - x,
    height = zone.to.y - y
  const field = (
    name: string,
    value: number,
    min: number,
    max: number,
    apply: (n: number) => Zone,
  ) => (
    <label>
      {t(`restyling:${name}`)}
      <input
        key={value}
        className="block w-full rounded bg-black/5 p-2"
        type="number"
        step="any"
        min={min}
        max={max}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const input = e.currentTarget
          if (input.value && input.validity.valid && input.valueAsNumber !== value)
            change(apply(input.valueAsNumber))
          else input.value = String(value)
        }}
      />
    </label>
  )
  return (
    <div className="grid grid-cols-2 gap-2">
      {field('x', x, 0, shape.length - 1, (n) => ({
        ...zone,
        from: { x: n, y },
        to: { ...zone.to, x: Math.min(shape.length, n + width) },
      }))}
      {field('y', y, 0, shape.height - 1, (n) => ({
        ...zone,
        from: { x, y: n },
        to: { ...zone.to, y: Math.min(shape.height, n + height) },
      }))}
      {field('width', width, 1, shape.length - x, (n) => ({
        ...zone,
        to: { ...zone.to, x: x + n },
      }))}
      {field('height', height, 1, shape.height - y, (n) => ({
        ...zone,
        to: { ...zone.to, y: y + n },
      }))}
    </div>
  )
}

export function Surfaces({ target }: { target: Target }) {
  const { t } = useTranslation()
  const level = useLevel()
  const defaults = useProject((p) => p.defaults)
  const current = surface(level, target)
  if (!current) return null
  const { id, kind } = target
  const wall = target.kind === 'wall' ? target : undefined
  const side = wall?.side ?? 'left'
  const face = target.kind === 'room' ? (target.surface ?? 'floor') : undefined
  const shape = wall ? service('geometry').wallShapes(level, defaults)[id] : undefined
  const room = wall
    ? Object.values(level.rooms).find((r) =>
        r.wallSides.some((s) => s.wallId === id && s.side === side),
      )
    : undefined
  const index = wall?.zone ?? -1
  const zone = current.zones[index]
  const base = current.base
  const use = zone?.use ?? base
  const key = JSON.stringify([kind, id, face ?? side, zone ? index : -1])
  const choose = (zone?: number) => {
    const next: WallTarget = { kind: 'wall', id, side, ...(zone !== undefined && { zone }) }
    select(next)
  }
  function edit(label: string, recipe: (s: SurfaceFinish) => void, merge = false) {
    projectStore.edit(
      `restyling:${label}`,
      (draft) => {
        const dest = surface(draft, target)
        if (dest) recipe(dest)
      },
      merge ? { mergeKey: key } : {},
    )
  }
  function update(finish?: PartFinish) {
    const reset =
      face === 'floor'
        ? defaultFloorFinish()
        : face === 'ceiling'
          ? defaultCeilingFinish()
          : defaultWallFinish()
    const next = !finish
      ? zone
        ? base
        : reset.base
      : finish.kind === 'replace'
        ? finish.use
        : { ...use, tint: finish.color }
    edit(
      finish ? 'change' : 'reset',
      (dest) => {
        const area = dest.zones[index]
        if (zone && area) area.use = next
        else if (!zone) dest.base = next
      },
      !!finish,
    )
  }
  const { FinishEditor } = service('materials')
  return (
    <>
      {kind === 'column' ? (
        <strong>{t('restyling:column')}</strong>
      ) : (
        <select
          className="w-full rounded-lg bg-black/5 p-2"
          aria-label={t('restyling:surface')}
          value={face ?? side}
          onChange={(e) => {
            const value = e.target.value
            if (value === 'left' || value === 'right') select({ kind: 'wall', id, side: value })
            else if (value === 'floor' || value === 'ceiling')
              select({ kind: 'room', id, surface: value })
          }}
        >
          {(wall ? ['left', 'right'] : ['floor', 'ceiling']).map((name) => (
            <option key={name} value={name}>
              {t(`restyling:${name}`)}
            </option>
          ))}
        </select>
      )}
      {wall && shape && (
        <>
          {current.zones.length > 0 && (
            <select
              className="rounded-lg bg-black/5 p-2"
              aria-label={t('restyling:area')}
              value={zone ? index : -1}
              onChange={(e) =>
                choose(Number(e.target.value) < 0 ? undefined : Number(e.target.value))
              }
            >
              <option value={-1}>{t('restyling:base')}</option>
              {current.zones.map((_, i) => (
                <option key={String(i + 1)} value={i}>
                  {t('restyling:zone', { number: i + 1 })}
                </option>
              ))}
            </select>
          )}
          {zone && (
            <>
              <Bounds
                key={key}
                zone={zone}
                shape={shape}
                change={(next) =>
                  edit('resize', (s) => {
                    s.zones[index] = next
                  })
                }
              />
              <p>{t('restyling:hint')}</p>
              <Button
                onClick={() => {
                  edit('remove', (s) => {
                    s.zones.splice(index, 1)
                  })
                  choose()
                }}
              >
                {t('restyling:remove')}
              </Button>
            </>
          )}
          <Button
            onClick={() => {
              edit('add', (s) => {
                s.zones.push({
                  from: { x: 0, y: 0 },
                  to: { x: shape.length, y: Math.min(1200, shape.height) },
                  use: { ...current.base },
                })
              })
              choose(current.zones.length)
            }}
          >
            {t('restyling:add')}
          </Button>
        </>
      )}
      <FinishEditor key={key} value={{ kind: 'replace', use }} onChange={update} />
      <Button onClick={() => update()}>{t('restyling:reset')}</Button>
      {room && !zone && (
        <Button
          onClick={() =>
            projectStore.edit('restyling:copy', (draft) => {
              for (const ref of room.wallSides) {
                const other = draft.walls[ref.wallId]
                if (other) other[ref.side].base = { ...use }
              }
            })
          }
        >
          {t('restyling:copy')}
        </Button>
      )}
    </>
  )
}
