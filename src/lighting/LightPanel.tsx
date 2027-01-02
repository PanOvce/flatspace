import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Project, Quality } from '@/contracts'
import {
  editorStore,
  type Gesture,
  projectStore,
  registries,
  useEditor,
  useLevel,
  useProject,
} from '@/core'
import { Button, Select } from '@/ui/controls'
import { saveQuality } from './quality'
import { QUALITY } from './settings'
import {
  clockTime,
  DEFAULT_SEASON,
  dayTimeOf,
  dayTimes,
  inSeason,
  LAST_MINUTE,
  type Season,
  seasons,
  solarPosition,
  solarTime,
  sunAt,
} from './solar'

/** As low as it gets at midnight in winter. */
const LOWEST_SUN = -65

type Key = keyof Project['sun'] | 'north' | 'time'

function SunSlider({
  name,
  min = 0,
  max,
  step = 1,
  value,
  set,
  shown,
}: {
  name: Key
  min?: number
  max: number
  step?: number
  value: number
  set: (project: Project, value: number) => void
  shown?: string
}) {
  const { t } = useTranslation()
  const gesture = useRef<Gesture>(null)
  const finish = () => {
    gesture.current?.commit()
    gesture.current = null
  }
  useEffect(() => () => void gesture.current?.commit(), [])

  const display =
    shown ??
    (name === 'strength'
      ? t('lighting:percent', { value: Math.round(value * 100) })
      : name === 'direction'
        ? t('lighting:compass', {
            value: Math.round(value),
            point: t(`lighting:points.${Math.round(value / 45) % 8}`),
          })
        : t('lighting:degrees', { value: Math.round(value) }))
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex justify-between">
        {t(`lighting:${name}`)}
        <span className="text-dim tabular-nums">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={t(`lighting:${name}`)}
        aria-valuetext={name === 'north' ? t('lighting:northValue', { value }) : display}
        // A drag is one undo step, however long it takes. Keys are merged when pressed quickly.
        onPointerDown={() => {
          gesture.current = projectStore.beginGesture('lighting:edit')
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onBlur={finish}
        onChange={(event) => {
          const next = Number(event.target.value)
          const recipe = (_: unknown, project: Project) => {
            set(project, next)
          }
          if (gesture.current) gesture.current.update(recipe)
          else projectStore.edit('lighting:edit', recipe, { mergeKey: `sun:${name}` })
        }}
      />
    </label>
  )
}

/** One click for the whole look, then the exact time. */
function TimeControls() {
  const { t } = useTranslation()
  const sun = useProject((p) => p.sun)
  const { season = DEFAULT_SEASON, minute } = solarTime(sun)
  const active = dayTimeOf(sun)
  return (
    <>
      <div className="grid grid-cols-2 gap-1">
        {dayTimes.map((time) => (
          <Button
            key={time}
            active={time === active}
            onClick={() => {
              // Otherwise a second click would add an undo step that does nothing.
              if (time === active) return
              projectStore.edit('lighting:edit', (_, p) => {
                p.sun = sunAt(time, season)
              })
            }}
          >
            {t(`lighting:${time}`)}
          </Button>
        ))}
      </div>
      <SunSlider
        name="time"
        max={LAST_MINUTE}
        value={minute}
        shown={clockTime(minute)}
        set={(p, v) => {
          Object.assign(p.sun, solarPosition(season, v))
        }}
      />
    </>
  )
}

/** North and the details of the sun. */
function SunControls() {
  const { t } = useTranslation()
  const north = useProject((p) => p.northAngle)
  const sun = useProject((p) => p.sun)
  const { season } = solarTime(sun)
  return (
    <>
      <div className="flex items-center gap-2">
        <svg width="48" height="48" viewBox="-24 -24 48 48" aria-hidden="true">
          <circle r="22" stroke="currentColor" opacity=".35" fill="none" />
          <g transform={`rotate(${north})`}>
            <path d="M-5 0 0 18 5 0Z" fill="currentColor" opacity=".35" />
            <path d="M-5 0 0 -12 5 0Z" fill="currentColor" />
          </g>
          <text
            x={16 * Math.sin((north * Math.PI) / 180)}
            y={-16 * Math.cos((north * Math.PI) / 180) + 3}
            textAnchor="middle"
            fontSize="10"
            fill="currentColor"
          >
            {t('lighting:points.0')}
          </text>
        </svg>
        <SunSlider
          name="north"
          value={north}
          max={359}
          set={(p, v) => {
            p.northAngle = v
          }}
        />
      </div>
      <label className="flex items-center justify-between gap-2">
        {t('lighting:season')}
        <Select
          value={season ?? ''}
          onChange={(event) => {
            const next = event.target.value as Season
            projectStore.edit('lighting:edit', (_, p) => {
              p.sun = inSeason(p.sun, next)
            })
          }}
        >
          {!season && (
            <option disabled value="">
              {t('lighting:manual')}
            </option>
          )}
          {seasons.map((id) => (
            <option key={id} value={id}>
              {t(`lighting:${id}`)}
            </option>
          ))}
        </Select>
      </label>
      <p className="text-xs text-dim">{t('lighting:hint')}</p>
      {(['elevation', 'direction', 'strength'] as const).map((name) => (
        <SunSlider
          key={name}
          name={name}
          value={sun[name]}
          min={name === 'elevation' ? LOWEST_SUN : 0}
          max={{ elevation: 85, direction: 359, strength: 2 }[name]}
          step={name === 'strength' ? 0.05 : 1}
          set={(p, v) => {
            p.sun[name] = v
          }}
        />
      ))}
    </>
  )
}

export function QualityPanel() {
  const { t } = useTranslation()
  const quality = useEditor((state) => state.quality)
  return (
    <div className="flex gap-1">
      {(Object.keys(QUALITY) as Quality[]).map((id) => (
        <Button
          key={id}
          active={id === quality}
          className="flex-1"
          onClick={() => {
            saveQuality(id)
            editorStore.setState({ quality: id })
          }}
        >
          {t(`lighting:${id}`)}
        </Button>
      ))}
    </div>
  )
}

export function LightPanel() {
  const { t } = useTranslation()
  const { items } = useLevel()
  const lamps = Object.entries(items).filter(
    ([, item]) =>
      item.source.kind === 'catalogue' && registries.itemTypes.get(item.source.typeId)?.light,
  )
  return (
    <div className="flex flex-col gap-3">
      <TimeControls />
      {lamps.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {[true, false].map((on) => (
            <Button
              key={String(on)}
              disabled={lamps.every(([, item]) => (item.lightOn !== false) === on)}
              onClick={() =>
                projectStore.edit('lighting:lamps', (level) => {
                  for (const [id] of lamps) {
                    const lamp = level.items[id]
                    if (lamp) lamp.lightOn = on
                  }
                })
              }
            >
              {t(on ? 'lighting:on' : 'lighting:off')}
            </Button>
          ))}
        </div>
      )}
      <details>
        <summary className="cursor-pointer">{t('lighting:more')}</summary>
        <div className="mt-2 flex flex-col gap-3">
          <SunControls />
        </div>
      </details>
    </div>
  )
}
