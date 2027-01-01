import type { Item } from '@/contracts'
import type { Option, OptionValues } from './starter-type'

const valueOf = (option: Option, value: unknown): number | boolean => {
  if (option.kind === 'boolean') return typeof value === 'boolean' ? value : option.default
  if (typeof value !== 'number' || !Number.isFinite(value)) return option.default
  return Math.min(option.max, Math.max(option.min, Math.round(value)))
}

/** The item's settings, with defaults filled in and impossible values from files corrected. */
export function optionValues(options: Option[] = [], { source }: Pick<Item, 'source'>) {
  const params = source.kind === 'catalogue' ? source.params : undefined
  return Object.fromEntries(
    options.map((option) => [option.id, valueOf(option, params?.[option.id])]),
  ) as OptionValues
}
