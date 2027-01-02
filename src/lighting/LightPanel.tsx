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
import { Button } from '@/ui/controls'
import { QUALITY } from './settings'

type Key = keyof Project['sun']

function SunSlider({ name, max, step }: { name: Key; max: number; step: number }) {
  const { t } = useTranslation()
  const value = useProject((project) => project.sun[name])
  const gesture = useRef<Gesture>(null)
  const finish = () => {
    gesture.current?.commit()
    gesture.current = null
  }
  useEffect(() => () => void gesture.current?.commit(), [])

  const shown =
    name === 'strength'
      ? t('lighting:percent', { value: Math.round(value * 100) })
      : name === 'direction'
        ? t('lighting:compass', {
            value: Math.round(value),
            point: t(`lighting:points.${Math.round(value / 45) % 8}`),
          })
        : t('lighting:degrees', { value: Math.round(value) })
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between">
        {t(`lighting:${name}`)}
        <span className="text-black/60 tabular-nums">{shown}</span>
      </span>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        className="accent-[#25342f]"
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
            project.sun[name] = next
          }
          if (gesture.current) gesture.current.update(recipe)
          else projectStore.edit('lighting:edit', recipe, { mergeKey: `sun:${name}` })
        }}
      />
    </label>
  )
}

export function LightPanel() {
  const { t } = useTranslation()
  const { items } = useLevel()
  const lamps = Object.entries(items).filter(
    ([, item]) =>
      item.source.kind === 'catalogue' && registries.itemTypes.get(item.source.typeId)?.light,
  )
  const quality = useEditor((state) => state.quality)
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex items-center gap-1">
        <legend className="mb-1">{t('lighting:quality')}</legend>
        {(Object.keys(QUALITY) as Quality[]).map((id) => (
          <Button
            key={id}
            active={id === quality}
            className="flex-1"
            onClick={() => editorStore.setState({ quality: id })}
          >
            {t(`lighting:${id}`)}
          </Button>
        ))}
      </fieldset>
      <SunSlider name="elevation" max={85} step={1} />
      <SunSlider name="direction" max={359} step={1} />
      <SunSlider name="strength" max={2} step={0.05} />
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
    </div>
  )
}
