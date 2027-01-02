/** Shared pieces of SVG. Sizes are in screen pixels unless they belong to the flat. */
import { useTranslation } from 'react-i18next'
import { leftNormal, type Opening, type Point } from '@/contracts'
import { formatLength } from './lengths'
import { add, distance, middle, screenAngle, uprightAngle } from './math'

export const INK = 'var(--color-wall)'
export const HIGHLIGHT = 'var(--color-accent)'
export const WARNING = 'var(--color-danger)'
export const PAPER = 'var(--color-canvas)'
export const MEASURE = 'var(--color-measure)'

export const toPath = (...polygons: (readonly Point[])[]) =>
  polygons.map((points) => `M${points.map((p) => `${p.x} ${p.y}`).join('L')}Z`).join('')

type LabelProps = {
  at: Point
  text: string
  mmPerPixel: number
  color?: string
  size?: number
  /** Degrees, clockwise on the screen. */
  angle?: number
  weight?: number
}

/** Text with a light edge, readable on top of anything and at any zoom. */
export const Label = ({
  at,
  text,
  mmPerPixel,
  color = INK,
  size = 12,
  angle = 0,
  weight = 500,
}: LabelProps) => (
  <text
    transform={`translate(${at.x} ${at.y}) rotate(${angle}) scale(${mmPerPixel})`}
    textAnchor="middle"
    dominantBaseline="central"
    fontSize={size}
    fontWeight={weight}
    fill={color}
    stroke="var(--color-panel)"
    strokeOpacity={0.9}
    strokeWidth={4}
    strokeLinejoin="round"
    paintOrder="stroke"
    pointerEvents="none"
  >
    {text}
  </text>
)

/** About how wide a label is, without having to measure it. */
export const labelWidth = (text: string, size = 12) => text.length * size * 0.6

type DimensionProps = {
  from: Point
  to: Point
  mmPerPixel: number
  /** Distance from the measured line, to the left when going from `from` to `to`. */
  offset?: number
  color?: string
  unit?: boolean
}

/** A dimension line with its length. Left out when there is no space for the number. */
export function Dimension({
  from,
  to,
  mmPerPixel,
  offset = 0,
  color = MEASURE,
  unit = false,
}: DimensionProps) {
  const { t, i18n } = useTranslation()
  const length = distance(from, to)
  const number = formatLength(length, i18n.language)
  const text = unit ? t('editor2d:cm', { length: number }) : number
  const size = 11
  if (length / mmPerPixel < labelWidth(text, size) + 6) return null
  const normal = leftNormal(from, to)
  const [a, b] = [add(from, normal, offset * mmPerPixel), add(to, normal, offset * mmPerPixel)]
  const tick = (p: Point) => {
    const [start, end] = [add(p, normal, -4 * mmPerPixel), add(p, normal, 4 * mmPerPixel)]
    return `M${start.x} ${start.y}L${end.x} ${end.y}`
  }
  return (
    <g pointerEvents="none" data-dimension={Math.round(length)}>
      <path
        d={`M${a.x} ${a.y}L${b.x} ${b.y}${tick(a)}${tick(b)}`}
        stroke={color}
        strokeWidth={mmPerPixel}
        fill="none"
      />
      <Label
        at={middle(a, b)}
        text={text}
        mmPerPixel={mmPerPixel}
        color={color}
        size={size}
        angle={uprightAngle(screenAngle(from, to))}
      />
    </g>
  )
}

export const Guides = ({
  guides,
  mmPerPixel,
}: {
  guides: [Point, Point][]
  mmPerPixel: number
}) => (
  <g pointerEvents="none">
    {guides.map(([a, b]) => (
      <line
        key={`${a.x},${a.y},${b.x},${b.y}`}
        {...{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }}
        stroke={HIGHLIGHT}
        strokeWidth={mmPerPixel}
        strokeDasharray={`${5 * mmPerPixel} ${4 * mmPerPixel}`}
        opacity={0.7}
      />
    ))}
  </g>
)

/** Puts what it contains on a wall: x runs along it, y to its right, the centre line is y = 0. */
export const onWall = (from: Point, to: Point) =>
  `translate(${from.x} ${from.y}) rotate(${screenAngle(from, to)})`

/** A door, window or opening, to be drawn inside `onWall`. */
export function OpeningSymbol({
  opening: { kind, offset, width, swing },
  thickness,
  mmPerPixel,
  color = INK,
}: {
  opening: Pick<Opening, 'kind' | 'offset' | 'width' | 'swing'>
  thickness: number
  mmPerPixel: number
  color?: string
}) {
  const half = thickness / 2
  const end = offset + width
  return (
    <g stroke={color} strokeWidth={1.25 * mmPerPixel} fill="none">
      {/* Slightly thicker than the wall, to cover the soft edge of its colour. */}
      <rect
        x={offset}
        y={-half - 0.75 * mmPerPixel}
        width={width}
        height={thickness + 1.5 * mmPerPixel}
        fill={kind === 'window' ? 'var(--color-glass)' : 'var(--color-panel)'}
        stroke="none"
      />
      <path d={`M${offset} ${-half}V${half}M${end} ${-half}V${half}`} />
      {kind === 'window' && (
        <path d={`M${offset} ${-half}H${end}M${offset} 0H${end}M${offset} ${half}H${end}`} />
      )}
      {kind === 'opening' && (
        <path
          d={`M${offset} ${-half}H${end}M${offset} ${half}H${end}`}
          strokeDasharray={`${4 * mmPerPixel} ${4 * mmPerPixel}`}
          opacity={0.6}
        />
      )}
      {kind === 'door' && swing && <DoorSwing {...{ offset, width, swing, half, mmPerPixel }} />}
    </g>
  )
}

/** The open door leaf, and the quarter circle it sweeps. */
function DoorSwing({
  offset,
  width,
  swing,
  half,
  mmPerPixel,
}: {
  offset: number
  width: number
  swing: NonNullable<Opening['swing']>
  half: number
  mmPerPixel: number
}) {
  const atFrom = swing.startsWith('left')
  const hinge = atFrom ? offset : offset + width
  const latch = atFrom ? offset + width : offset
  const sign = swing.endsWith('in') ? -1 : 1
  const [face, tip] = [sign * half, sign * (half + width)]
  const clockwise = atFrom === sign > 0 ? 0 : 1
  return (
    <g pointerEvents="none" data-swing={swing}>
      <path d={`M${hinge} ${face}V${tip}`} strokeWidth={2 * mmPerPixel} />
      <path
        d={`M${hinge} ${tip}A${width} ${width} 0 0 ${clockwise} ${latch} ${face}`}
        opacity={0.5}
        strokeWidth={mmPerPixel}
      />
    </g>
  )
}
