import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber, parseNumber } from './numbers'

type Props = {
  label: string
  value: number
  min?: number
  max?: number
  disabled?: boolean
  onChange(value: number): void
}

/** Takes the number on Enter or when the field is left. Escape brings the old one back. */
export function NumberField({ label, value, min = -1e5, max = 1e5, disabled, onChange }: Props) {
  const { i18n } = useTranslation()
  const [text, setText] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const shown = formatNumber(value, i18n.language)

  const commit = () => {
    setText(undefined)
    const number = text === undefined || text === shown ? undefined : parseNumber(text)
    if (number !== undefined) onChange(Math.min(max, Math.max(min, number)))
  }

  // A click that selects something else removes this field before it loses the focus.
  const latest = useRef(commit)
  latest.current = commit
  const editing = text !== undefined
  useEffect(() => {
    if (!editing) return
    const leave = (event: PointerEvent) => {
      if (event.target !== input.current) latest.current()
    }
    window.addEventListener('pointerdown', leave, true)
    return () => window.removeEventListener('pointerdown', leave, true)
  }, [editing])

  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs">
      {label}
      <input
        ref={input}
        value={text ?? shown}
        disabled={disabled}
        inputMode="decimal"
        className="w-full rounded-lg bg-black/5 px-2 py-1 text-sm tabular-nums disabled:opacity-40"
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit()
          if (event.key === 'Escape') setText(undefined)
        }}
      />
    </label>
  )
}
