import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber, parseAngle } from './lengths'

/** Saves on Enter and when it loses focus. */
export function AngleInput({
  label,
  value,
  limit,
  disabled,
  onSave,
}: {
  label: string
  value: number
  limit: number
  disabled?: boolean
  onSave: (degrees: number) => void
}) {
  const { i18n } = useTranslation()
  const [draft, setDraft] = useState<string>()
  const parsed = draft === undefined ? value : parseAngle(draft)
  const valid = parsed !== undefined && Math.abs(parsed) <= limit
  return (
    <label className="flex items-center gap-2">
      <span className="flex-1">{label}</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        className={`w-18 rounded-lg px-2 py-1 text-right tabular-nums ${valid ? 'bg-black/5' : 'bg-[#f8dccf]'}`}
        value={draft ?? formatNumber(value, i18n.language, 2)}
        disabled={disabled}
        aria-invalid={!valid}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== undefined && valid && parsed !== value) onSave(parsed)
          setDraft(undefined)
        }}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
      <span className="text-black/60">°</span>
    </label>
  )
}
