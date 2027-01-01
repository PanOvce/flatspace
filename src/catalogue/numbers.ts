/** Reads what a person types, with a decimal comma or point. */
export function parseNumber(text: string): number | undefined {
  const plain = text.replace(/\s/g, '').replace(',', '.').replace('−', '-')
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : undefined
}

/** With at most one decimal, without separators between thousands. */
export const formatNumber = (value: number, language: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 1, useGrouping: false }).format(
    Math.abs(value) < 0.05 ? 0 : value,
  )
