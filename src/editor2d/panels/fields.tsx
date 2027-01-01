/** Input fields for the properties panels. They save on Enter and when they lose focus. */
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/ui/controls'
import { deleteSelection } from '../delete-selection'
import { formatLength, formatNumber, parseAngle, parseLength } from '../lengths'

const BOX = 'rounded-lg bg-black/5 px-2 py-1 outline-offset-1 focus-visible:outline-2'

type ValueProps = {
  label: string
  /** Undefined when several things with different values are selected. */
  value: number | undefined
  onSave: (value: number) => void
  min?: number
  max?: number
}

function ValueField({
  label,
  value,
  onSave,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  unit,
  format,
  parse,
}: ValueProps & {
  unit: string
  format: (value: number) => string
  parse: (text: string) => number | undefined
}) {
  const { t } = useTranslation()
  const id = useId()
  const [draft, setDraft] = useState<string>()
  const parsed = draft === undefined ? undefined : parse(draft)
  const valid = draft === undefined || (parsed !== undefined && parsed >= min && parsed <= max)
  const shown = value === undefined ? '' : format(value)
  const input = useRef<HTMLInputElement>(null)
  // Leaving another field can change this value just after it was focused, which would drop the
  // selection and add what is typed to the old number.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the shown text changes
  useLayoutEffect(() => {
    if (input.current === document.activeElement) input.current?.select()
  }, [shown])
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="min-w-0 flex-1">
        {label}
      </label>
      <input
        ref={input}
        id={id}
        inputMode="decimal"
        autoComplete="off"
        className={`${BOX} w-18 text-right tabular-nums ${valid ? 'outline-[#25342f]' : 'bg-[#f8dccf] outline-[#dc5327]'}`}
        value={draft ?? shown}
        placeholder={value === undefined ? t('editor2d:mixed') : undefined}
        aria-invalid={!valid}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          // Compared as text: what is shown is rounded, and must not replace the exact value.
          if (parsed !== undefined && valid && draft !== shown) onSave(parsed)
          setDraft(undefined)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') setDraft(undefined)
        }}
      />
      <span className="w-6 text-black/60">{unit}</span>
    </div>
  )
}

/** A length in centimetres. The value, `min` and `max` are millimetres. */
export function LengthField(props: ValueProps) {
  const { t, i18n } = useTranslation()
  return (
    <ValueField
      min={1}
      {...props}
      unit={t('editor2d:cmUnit')}
      format={(value) => formatLength(value, i18n.language)}
      parse={parseLength}
    />
  )
}

export function AngleField(props: ValueProps) {
  const { i18n } = useTranslation()
  return (
    <ValueField
      {...props}
      unit="°"
      format={(value) => formatNumber(value, i18n.language)}
      parse={parseAngle}
    />
  )
}

export const Fields = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-2">{children}</div>
)

export function DeleteButton() {
  const { t } = useTranslation()
  return (
    <Button className="mt-1" onClick={deleteSelection}>
      {t('editor2d:delete')}
    </Button>
  )
}

/** The value all entries share, or undefined when they differ. */
export const shared = <T,>(values: T[]): T | undefined =>
  values.every((value) => value === values[0]) ? values[0] : undefined
