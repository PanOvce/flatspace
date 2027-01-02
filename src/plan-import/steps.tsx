/** The steps of the import dialog that work on the picture. */
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Point } from '@/contracts'
import { Button, Icon, Input, useTouch } from '@/ui/controls'
import { formatNumber, parseLength } from './lengths'
import { AngleInput } from './NumberInput'
import type { Pdf } from './pdf'
import type { Picture } from './picture'
import {
  corners,
  cropBetween,
  type Grip,
  gripAt,
  isWhole,
  mmPerPixel,
  moved,
  type Preparation,
  type Rect,
  resized,
  result,
  straightening,
  untouched,
} from './preparation'
import { Handle, type Shown, Stage, toScreen } from './Stage'
import { apply, distance, invert } from './transform'

export type StepProps = {
  picture: Picture
  preparation: Preparation
  onChange: (change: Partial<Preparation>) => void
}

/** How near the pointer must be to take hold of something, in screen pixels. */
const REACH = 14

const Hint = ({ children }: { children: string }) => <p className="text-dim text-sm">{children}</p>

// --- choosing a file ---

export function FileStep({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  const { t } = useTranslation()
  const [over, setOver] = useState(false)
  const choose = useRef(onFile)
  choose.current = onFile
  useEffect(() => {
    // Anywhere, because a file dropped next to the box would otherwise replace the whole page.
    const drag = (event: DragEvent) => {
      event.preventDefault()
      setOver(event.type === 'dragover')
      const file = event.type === 'drop' && event.dataTransfer?.files[0]
      if (file && !/\.glb$/i.test(file.name)) choose.current(file)
    }
    const types = ['dragover', 'dragleave', 'drop'] as const
    for (const type of types) window.addEventListener(type, drag)
    return () => {
      for (const type of types) window.removeEventListener(type, drag)
    }
  }, [])
  return (
    <label
      className={`grid min-h-0 flex-1 cursor-pointer place-content-center gap-3 rounded-xl border-2 border-dashed p-8 text-center focus-within:outline-2 focus-within:outline-accent ${over ? 'border-accent bg-soft' : 'border-line bg-fill hover:bg-fill'}`}
    >
      <span className="font-medium text-lg">
        {t(busy ? 'plan-import:file.reading' : 'plan-import:file.choose')}
      </span>
      <span className="text-dim">{t('plan-import:file.types')}</span>
      <span className="text-dim">{t('plan-import:file.private')}</span>
      <input
        type="file"
        className="sr-only"
        aria-label={t('plan-import:file.input')}
        accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // So that choosing the same file again also counts.
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}

// --- picking a page ---

function Page({
  pdf,
  number,
  chosen,
  onChoose,
}: {
  pdf: Pdf
  number: number
  chosen: boolean
  onChoose: () => void
}) {
  const { t } = useTranslation()
  const button = useRef<HTMLButtonElement>(null)
  const [state, setState] = useState<'waiting' | 'ready' | 'failed'>('waiting')
  useEffect(() => {
    const element = button.current
    if (!element) return
    let closed = false
    // Only pages that are scrolled into view: a PDF can have hundreds.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      pdf.render(number, 300).then(
        ({ canvas }) => {
          if (closed) return
          canvas.className = 'max-h-44 max-w-full shadow'
          element.querySelector('[data-page]')?.replaceChildren(canvas)
          setState('ready')
        },
        () => !closed && setState('failed'),
      )
    })
    observer.observe(element)
    return () => {
      closed = true
      observer.disconnect()
    }
  }, [pdf, number])
  return (
    <button
      ref={button}
      type="button"
      data-state={state}
      aria-pressed={chosen}
      className={`flex flex-col items-center gap-2 rounded-xl p-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${chosen ? 'bg-soft' : 'bg-fill hover:bg-fill-strong'}`}
      onClick={onChoose}
    >
      <span data-page className="grid h-44 w-full place-items-center text-dim" />
      {t(state === 'failed' ? 'plan-import:page.failed' : 'plan-import:page.number', { number })}
    </button>
  )
}

export function PageStep({
  pdf,
  page,
  busy,
  onPage,
}: {
  pdf: Pdf
  page: number | undefined
  busy: boolean
  onPage: (page: number) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <Hint>{t(busy ? 'plan-import:page.opening' : 'plan-import:page.hint')}</Hint>
      <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 overflow-y-auto p-1">
        {Array.from({ length: pdf.pageCount }, (_, i) => i + 1).map((number) => (
          <Page
            key={number}
            pdf={pdf}
            number={number}
            chosen={number === page}
            onChoose={() => !busy && onPage(number)}
          />
        ))}
      </div>
    </>
  )
}

// --- cropping ---

const CORNERS: { name: string; grip: Grip }[] = [
  { name: 'topLeft', grip: { x: -1, y: -1 } },
  { name: 'topRight', grip: { x: 1, y: -1 } },
  { name: 'bottomRight', grip: { x: 1, y: 1 } },
  { name: 'bottomLeft', grip: { x: -1, y: 1 } },
]

function cropCursor(grip: Grip | undefined) {
  if (!grip) return 'crosshair'
  if (!grip.x) return 'ns-resize'
  if (!grip.y) return 'ew-resize'
  return grip.x === grip.y ? 'nwse-resize' : 'nesw-resize'
}

export function CropStep({ picture: { canvas }, preparation: { crop }, onChange }: StepProps) {
  const { t } = useTranslation()
  const touch = useTouch()
  const drag = useRef<{ from: Point; crop: Rect; grip?: Grip; move: boolean }>(undefined)
  const [cursor, setCursor] = useState('crosshair')
  const shown: Shown = {
    canvas,
    width: canvas.width,
    height: canvas.height,
    part: untouched(canvas).crop,
    matrix: [1, 0, 0, 1, 0, 0],
  }
  const inside = ({ x, y }: Point) =>
    x > crop.x && y > crop.y && x < crop.x + crop.width && y < crop.y + crop.height
  const movable = (point: Point) => inside(point) && !isWhole(crop, canvas)
  return (
    <>
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Hint>{t(touch ? 'plan-import:crop.touchHint' : 'plan-import:crop.hint')}</Hint>
        </div>
        <Button
          disabled={isWhole(crop, canvas)}
          onClick={() => onChange({ crop: untouched(canvas).crop })}
        >
          {t('plan-import:crop.reset')}
        </Button>
      </div>
      <Stage
        label={t('plan-import:crop.label')}
        shown={shown}
        cursor={cursor}
        onDown={(point, { scale }) => {
          const grip = gripAt(crop, point, REACH / scale)
          drag.current = { from: point, crop, grip, move: !grip && movable(point) }
        }}
        onMove={(point, { scale }) => {
          const now = drag.current
          if (!now) {
            const grip = gripAt(crop, point, REACH / scale)
            setCursor(!grip && movable(point) ? 'move' : cropCursor(grip))
            return
          }
          const by = { x: point.x - now.from.x, y: point.y - now.from.y }
          if (now.grip) onChange({ crop: resized(now.crop, now.grip, by, canvas) })
          else if (now.move) onChange({ crop: moved(now.crop, by, canvas) })
          // A click isn't a new rectangle.
          else if (Math.min(Math.abs(by.x), Math.abs(by.y)) * scale > 8) {
            onChange({ crop: cropBetween(now.from, point, canvas) ?? now.crop })
          }
        }}
        onUp={() => {
          drag.current = undefined
        }}
        onCancel={() => {
          if (drag.current) onChange({ crop: drag.current.crop })
          drag.current = undefined
        }}
      >
        {(view, size) => {
          const [a, , b] = corners(crop).map((corner) => toScreen(view, corner))
          if (!a || !b) return null
          return (
            <>
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <path
                  d={`M0 0H${size.width}V${size.height}H0ZM${a.x} ${a.y}H${b.x}V${b.y}H${a.x}Z`}
                  fill="var(--color-ink)"
                  fillOpacity="0.45"
                  fillRule="evenodd"
                />
                <rect
                  x={a.x}
                  y={a.y}
                  width={b.x - a.x}
                  height={b.y - a.y}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                />
              </svg>
              {CORNERS.map(({ name, grip }) => (
                <Handle
                  key={name}
                  label={t(`plan-import:crop.${name}`)}
                  at={{ x: grip.x < 0 ? a.x : b.x, y: grip.y < 0 ? a.y : b.y }}
                  onStep={(by) => onChange({ crop: resized(crop, grip, by, canvas) })}
                />
              ))}
            </>
          )
        }}
      </Stage>
    </>
  )
}

/** The cropped and turned picture, drawn directly from the loaded one. */
function finished({ canvas }: Picture, preparation: Preparation): Shown {
  const { width, height, matrix } = result(preparation)
  return { canvas, width, height, part: preparation.crop, matrix }
}

// --- straightening ---

export function StraightenStep({ picture, preparation, onChange }: StepProps) {
  const { t } = useTranslation()
  const id = useId()
  const { quarters, angle } = preparation
  const shown = finished(picture, preparation)
  const [line, setLine] = useState<[Point, Point]>()
  const quarter = (by: number) => onChange({ quarters: (quarters + by + 4) % 4 })
  return (
    <>
      <Hint>{t('plan-import:straighten.hint')}</Hint>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => quarter(1)}>
          <Icon name="turn-left" /> {t('plan-import:straighten.left')}
        </Button>
        <Button onClick={() => quarter(-1)}>
          <Icon name="turn-right" /> {t('plan-import:straighten.right')}
        </Button>
        <label htmlFor={id} className="sr-only">
          {t('plan-import:straighten.slider')}
        </label>
        <input
          id={id}
          type="range"
          className="mx-2 min-w-40 flex-1"
          min={-45}
          max={45}
          step={0.1}
          // To the right is clockwise, which is what people expect from a slider.
          value={-angle}
          onChange={(event) => onChange({ angle: 0 - Number(event.target.value) })}
        />
        <AngleInput
          label={t('plan-import:straighten.angle')}
          value={0 - angle}
          limit={45}
          onSave={(degrees) => onChange({ angle: 0 - degrees })}
        />
      </div>
      <Stage
        label={t('plan-import:straighten.label')}
        shown={shown}
        loupe={line?.[1]}
        onDown={(point) => setLine([point, point])}
        onMove={(point) => line && setLine([line[0], point])}
        onUp={(point, { scale }) => {
          setLine(undefined)
          if (!line || distance(line[0], point) * scale < 3 * REACH) return
          // In the loaded picture, so that the turn so far doesn't matter.
          const back = invert(shown.matrix)
          onChange({ angle: straightening(apply(back, line[0]), apply(back, point)) })
        }}
        onCancel={() => setLine(undefined)}
      >
        {(view) => {
          const [a, b] = line?.map((point) => toScreen(view, point)) ?? []
          return (
            <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
              <pattern id={`${id}grid`} width="48" height="48" patternUnits="userSpaceOnUse">
                <path
                  d="M48 0H0V48"
                  fill="none"
                  stroke="var(--color-suggestion)"
                  strokeOpacity="0.3"
                />
              </pattern>
              <rect width="100%" height="100%" fill={`url(#${id}grid)`} />
              {a && b && (
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                />
              )}
            </svg>
          )
        }}
      </Stage>
    </>
  )
}

// --- setting the scale ---

const NAMES = ['first', 'second'] as const

export function ScaleStep({ picture, preparation, onChange }: StepProps) {
  const { t, i18n } = useTranslation()
  const touch = useTouch()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const { points, length } = preparation
  const [text, setText] = useState(() =>
    length ? formatNumber(length / 10, i18n.language, 2) : '',
  )
  const shown = finished(picture, preparation)
  const back = invert(shown.matrix)
  const seen = points.map((point) => apply(shown.matrix, point))
  /** The point being dragged, and how far beside it the pointer took hold. */
  const held = useRef<{ index: number; beside: Point }>(undefined)
  const [focused, setFocused] = useState<number>()
  const [hover, setHover] = useState<Point>()
  const limited = ({ x, y }: Point): Point => ({
    x: Math.min(shown.width, Math.max(0, x)),
    y: Math.min(shown.height, Math.max(0, y)),
  })
  const put = (index: number, point: Point) =>
    onChange({
      points: Object.assign([...points], { [index]: apply(back, limited(point)) }),
    })
  const perPixel = mmPerPixel(preparation)
  const metres = (pixels: number) =>
    formatNumber((pixels * (perPixel ?? 0)) / 1000, i18n.language, 2)
  const [a, b] = points
  const tooClose = a && b && length && !perPixel
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-60 flex-1">
          <Hint>
            {t(
              points.length < 2
                ? `plan-import:scale.${NAMES[points.length]}`
                : touch
                  ? 'plan-import:scale.adjustTouch'
                  : 'plan-import:scale.adjust',
            )}
          </Hint>
        </div>
        <label htmlFor={id}>{t('plan-import:scale.distance')}</label>
        <Input
          ref={input}
          id={id}
          inputMode="decimal"
          autoComplete="off"
          className="w-24 text-right tabular-nums"
          value={text}
          aria-invalid={!!text && !length}
          onChange={(event) => {
            setText(event.target.value)
            onChange({ length: parseLength(event.target.value) })
          }}
        />
        <span className="-ml-2 text-dim">cm</span>
      </div>
      <Stage
        label={t('plan-import:scale.label')}
        shown={shown}
        loupe={hover ?? (focused === undefined ? undefined : seen[focused])}
        onDown={(point, { scale }) => {
          const reach = REACH / scale
          const gaps = seen.map((end) => distance(end, point))
          const nearest = (gaps[1] ?? Number.POSITIVE_INFINITY) < (gaps[0] ?? 0) ? 1 : 0
          const near = seen[nearest]
          if (near && distance(near, point) <= reach) {
            // Taking hold of a point must not move it; the pointer is rarely exactly on it.
            held.current = {
              index: nearest,
              beside: { x: near.x - point.x, y: near.y - point.y },
            }
            setHover(near)
            return
          }
          const index = seen.length === 2 ? nearest : seen.length
          held.current = { index, beside: { x: 0, y: 0 } }
          setHover(limited(point))
          put(index, point)
        }}
        onMove={(point) => {
          const { index, beside = { x: 0, y: 0 } } = held.current ?? {}
          const at = limited({ x: point.x + beside.x, y: point.y + beside.y })
          setHover(at)
          if (index !== undefined) put(index, at)
        }}
        onUp={() => {
          if (held.current?.index === 1 && !text) input.current?.focus()
          held.current = undefined
        }}
        onLeave={() => !held.current && setHover(undefined)}
        onCancel={() => {
          held.current = undefined
        }}
      >
        {(view) => {
          const [from, to] = seen.map((point) => toScreen(view, point))
          return (
            <>
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {from && to && (
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke="var(--color-accent)"
                    strokeWidth="2"
                  />
                )}
              </svg>
              {seen.map((point, index) => (
                <Handle
                  // biome-ignore lint/suspicious/noArrayIndexKey: the first and the second point
                  key={index}
                  round
                  label={t(`plan-import:scale.point${index + 1}`)}
                  at={toScreen(view, point)}
                  onStep={(by) => {
                    setHover(undefined)
                    put(index, { x: point.x + by.x, y: point.y + by.y })
                  }}
                  onFocus={() => setFocused(index)}
                  onBlur={() => setFocused(undefined)}
                />
              ))}
            </>
          )
        }}
      </Stage>
      <p role="status" className="min-h-5 text-dim text-sm">
        {perPixel
          ? t('plan-import:scale.size', {
              width: metres(shown.width),
              height: metres(shown.height),
            })
          : tooClose
            ? t('plan-import:scale.tooClose')
            : ''}
      </p>
    </>
  )
}
