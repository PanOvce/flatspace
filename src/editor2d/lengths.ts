/** Lengths as people type and read them: centimetres, with a comma or a point. */

const IN_MM = { mm: 1, cm: 10, m: 1000 } as const

/** Millimetres, or undefined if it isn't a length. Centimetres unless a unit is given. */
export function parseLength(text: string): number | undefined {
  const match = text
    .trim()
    .toLowerCase()
    .match(/^(\d+(?:[.,]\d*)?|[.,]\d+)\s*(mm|cm|m)?$/)
  if (!match?.[1]) return undefined
  const value = Number(match[1].replace(',', '.'))
  // A tenth of a millimetre, so that 0.1 + 0.2 stays clean.
  return Math.round(value * IN_MM[(match[2] ?? 'cm') as keyof typeof IN_MM] * 10) / 10
}

/** A plain number of degrees, also negative. */
export function parseAngle(text: string): number | undefined {
  const match = text.trim().match(/^-?\d+(?:[.,]\d*)?\s*°?$/)
  return match ? Number.parseFloat(text.trim().replace(',', '.')) : undefined
}

export const formatNumber = (value: number, language: string, digits = 1) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: digits, useGrouping: false }).format(
    // Avoids "-0".
    Math.round(value * 10 ** digits) / 10 ** digits + 0,
  )

/** Centimetres without the unit. */
export const formatLength = (mm: number, language: string) => formatNumber(mm / 10, language)
