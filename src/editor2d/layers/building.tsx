import { useTranslation } from 'react-i18next'
import type { Column, Id, PlanLayerProps, WallShape } from '@/contracts'
import { selectable, service, useEditor, useIsSelected, useLevel, useProject } from '@/core'
import { HIGHLIGHT, INK, Label, labelWidth, OpeningSymbol, onWall, toPath } from '../drawing'
import { formatLength } from '../lengths'
import { screenAngle, uprightAngle } from '../math'

const useShapes = () => {
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  return service('geometry').wallShapes(level, defaults)
}

function RoomFloor({ id }: { id: Id }) {
  const shape = service('geometry').roomShapes(useLevel())[id]
  const selected = useIsSelected('room', id)
  if (!shape) return null
  return (
    <path
      {...selectable('room', id)}
      d={toPath(shape.outline, ...shape.holes)}
      fillRule="evenodd"
      fill={selected ? 'var(--color-soft)' : 'var(--color-panel)'}
    />
  )
}

export function RoomsLayer() {
  const { rooms } = useLevel()
  return Object.keys(rooms).map((id) => <RoomFloor key={id} id={id} />)
}

function RoomLabel({ id, number, mmPerPixel }: PlanLayerProps & { id: Id; number: number }) {
  const { t, i18n } = useTranslation()
  const level = useLevel()
  const shape = service('geometry').roomShapes(level)[id]
  const room = level.rooms[id]
  if (!shape || !room) return null
  const area = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(shape.area / 1e6)
  const name = room.name || t('editor2d:roomName', { number })
  const xs = shape.outline.map((p) => p.x)
  const space = (Math.max(...xs) - Math.min(...xs)) / mmPerPixel
  // Shrinks in narrow rooms, and disappears only when the room is a few pixels wide.
  const size = Math.max(9, Math.min(14, (14 * space) / labelWidth(name, 14)))
  if (space < 20) return null
  const { x, y } = shape.centre
  const line = size * 0.65 * mmPerPixel
  return (
    <>
      <Label at={{ x, y: y - line }} text={name} weight={600} {...{ size, mmPerPixel }} />
      <Label
        at={{ x, y: y + line }}
        text={t('editor2d:area', { area })}
        size={size * 0.9}
        mmPerPixel={mmPerPixel}
      />
    </>
  )
}

/** Above the furniture, so that it can't hide them. */
export function LabelsLayer(props: PlanLayerProps) {
  const { rooms } = useLevel()
  return Object.keys(rooms).map((id, i) => <RoomLabel key={id} id={id} number={i + 1} {...props} />)
}

/** Takes the clicks for one wall and shows that it is selected. */
function WallSurface({
  shape: { wallId, outline },
  mmPerPixel,
}: PlanLayerProps & { shape: WallShape }) {
  const selected = useIsSelected('wall', wallId)
  return (
    <path
      {...selectable('wall', wallId)}
      d={toPath(outline)}
      fill={selected ? HIGHLIGHT : 'transparent'}
      // Makes thin walls easier to hit.
      stroke="transparent"
      strokeWidth={6 * mmPerPixel}
      pointerEvents="all"
    />
  )
}

export function WallsLayer({ mmPerPixel }: PlanLayerProps) {
  const level = useLevel()
  const shapes = Object.values(useShapes())
  const isLow = ({ wallId }: WallShape) => level.walls[wallId]?.height !== undefined
  const outlines = (list: WallShape[]) => toPath(...list.map(({ outline }) => outline))
  return (
    <>
      {/* One shape for all walls. Drawn one by one, the background shines through their joints. */}
      <g strokeWidth={mmPerPixel} strokeLinejoin="round" pointerEvents="none">
        <path d={outlines(shapes.filter(isLow))} fill="var(--color-low-wall)" stroke={INK} />
        <path d={outlines(shapes.filter((shape) => !isLow(shape)))} fill={INK} stroke={INK} />
      </g>
      {shapes.map((shape) => (
        <WallSurface key={shape.wallId} shape={shape} mmPerPixel={mmPerPixel} />
      ))}
    </>
  )
}

function OpeningShape({ id, shape, mmPerPixel }: PlanLayerProps & { id: Id; shape: WallShape }) {
  const { i18n } = useTranslation()
  const level = useLevel()
  const selected = useIsSelected('opening', id)
  const opening = level.openings[id]
  const wall = level.walls[shape.wallId]
  if (!opening || !wall) return null
  const text = formatLength(opening.width, i18n.language)
  const angle = screenAngle(...shape.ends)
  const fits = opening.width / mmPerPixel > labelWidth(text, 10) + 6
  return (
    <g {...selectable('opening', id)} transform={onWall(...shape.ends)}>
      <OpeningSymbol
        opening={opening}
        thickness={wall.thickness}
        mmPerPixel={mmPerPixel}
        color={selected ? HIGHLIGHT : INK}
      />
      <rect
        x={opening.offset}
        y={-wall.thickness / 2}
        width={opening.width}
        height={wall.thickness}
        fill={selected ? HIGHLIGHT : 'transparent'}
        fillOpacity={0.3}
        stroke="transparent"
        strokeWidth={6 * mmPerPixel}
        pointerEvents="all"
      />
      {fits && (
        <Label
          at={{ x: opening.offset + opening.width / 2, y: 0 }}
          text={text}
          size={10}
          angle={uprightAngle(angle) - angle}
          mmPerPixel={mmPerPixel}
        />
      )}
    </g>
  )
}

export function OpeningsLayer(props: PlanLayerProps) {
  const { openings } = useLevel()
  const shapes = useShapes()
  return Object.entries(openings).map(([id, { wallId }]) => {
    const shape = shapes[wallId]
    return shape && <OpeningShape key={id} id={id} shape={shape} {...props} />
  })
}

export const columnTransform = ({ position, rotation }: Pick<Column, 'position' | 'rotation'>) =>
  // SVG turns clockwise, the document counter-clockwise.
  `translate(${position.x} ${position.y}) rotate(${-rotation})`

export const ColumnSymbol = ({
  size: { x, z },
  mmPerPixel,
  color = INK,
}: PlanLayerProps & { size: { x: number; z: number }; color?: string }) => (
  <>
    <rect
      x={-x / 2}
      y={-z / 2}
      width={x}
      height={z}
      fill={color}
      fillOpacity={0.55}
      stroke={color}
      strokeWidth={1.5 * mmPerPixel}
    />
    <path
      d={`M${-x / 2} ${-z / 2}L${x / 2} ${z / 2}M${x / 2} ${-z / 2}L${-x / 2} ${z / 2}`}
      stroke={color}
      strokeWidth={mmPerPixel}
    />
  </>
)

export function ColumnsLayer({ mmPerPixel }: PlanLayerProps) {
  const { columns } = useLevel()
  const selection = useEditor((state) => state.selection)
  return Object.entries(columns).map(([id, column]) => (
    <g key={id} {...selectable('column', id)} transform={columnTransform(column)}>
      <ColumnSymbol
        size={column.size}
        mmPerPixel={mmPerPixel}
        color={selection.some((entry) => entry.id === id) ? HIGHLIGHT : INK}
      />
    </g>
  ))
}
