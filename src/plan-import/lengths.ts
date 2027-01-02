/** Numbers as people type them, with a comma or a point. */

const IN_MM = { mm: 1, cm: 10, m: 1000 } as const

/** Millimetres. Centimetres unless a unit is given. Undefined if it isn't a length. */
export function parseLength(text: string): number | undefined {
  const match = text
    .trim()
    .toLowerCase()
    .match(/^(\d+(?:[.,]\d*)?|[.,]\d+)\s*(mm|cm|m)?$/)
  if (!match?.[1]) return undefined
  const value = Number(match[1].replace(',', '.'))
  return Math.round(value * IN_MM[(match[2] ?? 'cm') as keyof typeof IN_MM] * 10) / 10 || undefined
}

export function parseAngle(text: string): number | undefined {
  const match = text.trim().match(/^([+-]?\d+(?:[.,]\d*)?)\s*°?$/)
  return match?.[1] ? Number(match[1].replace(',', '.')) : undefined
}

export const formatNumber = (value: number, language: string, digits: number) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: digits, useGrouping: false }).format(
    value,
  )
