import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { editorStore, useEditor } from '@/core'
import { Button, useTouch } from '@/ui/controls'
import { capturePng } from './camera'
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
      <span aria-hidden="true" className="text-dim tabular-nums">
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
    />
  </label>
)

async function savePicture() {
  let picture: Blob
  try {
    picture = await capturePng()
  } catch (error) {
    // The button is there before the 3D view has loaded.
    console.error(error)
    editorStore.setState({ notice: 'viewer3d:pictureFailed' })
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(picture)
  link.download = 'flatspace.png'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

export function CameraPanel() {
  const { t } = useTranslation()
  const touch = useTouch()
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
      <Button onClick={savePicture}>{t('viewer3d:savePicture')}</Button>
      <p className="text-dim text-xs">{t(touch ? 'viewer3d:touchHelp' : 'viewer3d:help')}</p>
    </div>
  )
}
