import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { editorStore, useEditor } from '@/core'
import { viewSettings } from './view-settings'

type SliderProps = {
  label: string
  text: string
  value: number
  range: [min: number, max: number, step: number]
  onChange(value: number): void
}

const Slider = ({ label, text, value, range: [min, max, step], onChange }: SliderProps) => (
  <label className="flex flex-col gap-1">
    <span className="flex justify-between">
      {label}
      <span aria-hidden="true" className="text-black/60 tabular-nums">
        {text}
      </span>
    </span>
    <input
      type="range"
      aria-label={label}
      aria-valuetext={text}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
      className="accent-[#25342f]"
    />
  </label>
)

export function CameraPanel() {
  const { t } = useTranslation()
  const eyeHeight = useEditor((state) => state.eyeHeight)
  const speed = useStore(viewSettings, (state) => state.speed)
  return (
    <div className="flex flex-col gap-3">
      <Slider
        label={t('viewer3d:eyeHeight')}
        text={t('viewer3d:centimetres', { value: eyeHeight / 10 })}
        value={eyeHeight}
        range={[800, 2100, 10]}
        onChange={(value) => editorStore.setState({ eyeHeight: value })}
      />
      <Slider
        label={t('viewer3d:speed')}
        text={t('viewer3d:metresPerSecond', { value: (speed / 1000).toFixed(1) })}
        value={speed}
        range={[500, 5000, 100]}
        onChange={(value) => viewSettings.setState({ speed: value })}
      />
      <p className="text-black/60 text-xs">{t('viewer3d:help')}</p>
    </div>
  )
}
