import { HexColorInput, HexColorPicker } from 'react-colorful'
import { useTranslation } from 'react-i18next'
import type { MaterialsService } from '@/contracts'
import { paintedPart } from '@/core'

export const FinishEditor: MaterialsService['FinishEditor'] = ({ value, onChange }) => {
  const { t } = useTranslation()
  const color = value?.kind === 'tint' ? value.color : (value?.use.tint ?? '#cccccc')
  const change = (next: string) => {
    if (next.toLowerCase() !== color.toLowerCase()) onChange(paintedPart(next))
  }
  return (
    <div className="flex flex-col gap-3">
      <HexColorPicker color={color} onChange={change} style={{ width: '100%', height: 150 }} />
      <HexColorInput
        color={color}
        onChange={(next) => /^#[0-9a-f]{6}$/i.test(next) && change(next)}
        prefixed
        aria-label={t('materials:hex')}
        className="rounded-lg bg-black/5 px-3 py-2 font-mono uppercase"
      />
    </div>
  )
}
