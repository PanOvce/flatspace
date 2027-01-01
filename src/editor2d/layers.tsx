/** STAND-IN (package B): the plan without dimensions, door swings or an underlay. */
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import type { Id, Item, PlanLayerProps, Point } from '@/contracts'
import { registries, selectable, service, useIsSelected, useLevel, useProject } from '@/core'
import { viewport } from './plan-view'

const path = (...polygons: Point[][]) =>
  polygons.map((points) => `M${points.map((p) => `${p.x} ${p.y}`).join('L')}Z`).join('')

const HIGHLIGHT = '#dc5327'

export function GridLayer({ mmPerPixel }: PlanLayerProps) {
  const origin = useStore(viewport, (state) => state.origin)
  return (
    <>
      <pattern id="plan-grid" width="1000" height="1000" patternUnits="userSpaceOnUse">
        <path d="M1000 0H0V1000" fill="none" stroke="#dcd8ce" strokeWidth={mmPerPixel} />
      </pattern>
      <rect
        x={origin?.x}
        y={origin?.y}
        width={10_000 * mmPerPixel}
        height={10_000 * mmPerPixel}
        fill="url(#plan-grid)"
      />
    </>
  )
}

function RoomShape({ id, number, mmPerPixel }: PlanLayerProps & { id: Id; number: number }) {
  const { t, i18n } = useTranslation()
  const level = useLevel()
  const selected = useIsSelected('room', id)
  const shape = service('geometry').roomShapes(level)[id]
  const room = level.rooms[id]
  if (!shape || !room) return null
  const area = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(shape.area / 1e6)
  return (
    <g {...selectable('room', id)}>
      <path
        d={path(shape.outline, ...shape.holes)}
        fillRule="evenodd"
        fill={selected ? '#f8dccf' : '#ffffff'}
      />
      <text
        x={shape.centre.x}
        y={shape.centre.y}
        textAnchor="middle"
        fontSize={14 * mmPerPixel}
        fill="#38453e"
        pointerEvents="none"
      >
        <tspan fontWeight="600">{room.name || t('editor2d:roomName', { number })}</tspan>
        <tspan x={shape.centre.x} dy="1.3em">
          {t('editor2d:area', { area })}
        </tspan>
      </text>
    </g>
  )
}

export function RoomsLayer(props: PlanLayerProps) {
  const { rooms } = useLevel()
  return Object.keys(rooms).map((id, i) => <RoomShape key={id} id={id} number={i + 1} {...props} />)
}

function WallOutline({ id, outline }: { id: Id; outline: Point[] }) {
  const selected = useIsSelected('wall', id)
  const fill = selected ? HIGHLIGHT : '#38453e'
  return <path {...selectable('wall', id)} d={path(outline)} fill={fill} />
}

export function WallsLayer() {
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const shapes = service('geometry').wallShapes(level, defaults)
  return (
    <>
      {Object.values(shapes).map(({ wallId, outline }) => (
        <WallOutline key={wallId} id={wallId} outline={outline} />
      ))}
      {Object.entries(level.openings).map(([id, opening]) => {
        const wall = level.walls[opening.wallId]
        const shape = shapes[opening.wallId]
        if (!wall || !shape) return null
        const [from, to] = shape.ends
        const at = (distance: number) => ({
          x: from.x + ((to.x - from.x) * distance) / shape.length,
          y: from.y + ((to.y - from.y) * distance) / shape.length,
        })
        const a = at(opening.offset)
        const b = at(opening.offset + opening.width)
        return (
          <line
            key={id}
            {...selectable('opening', id)}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            strokeWidth={wall.thickness}
            stroke={opening.kind === 'window' ? '#a9cbd8' : '#f3f1eb'}
          />
        )
      })}
    </>
  )
}

function ItemSymbol({ id, item, mmPerPixel }: PlanLayerProps & { id: Id; item: Item }) {
  const selected = useIsSelected('item', id)
  const { x: width, z: depth } = item.size
  const type =
    item.source.kind === 'catalogue' ? registries.itemTypes.get(item.source.typeId) : undefined
  const body = item.parts.body
  const color = body?.kind === 'replace' ? body.use.tint : body?.color
  return (
    <g
      {...selectable('item', id)}
      // SVG turns clockwise, the document counter-clockwise.
      transform={`translate(${item.position.x} ${item.position.z}) rotate(${-item.rotationY})`}
      stroke={selected ? HIGHLIGHT : '#38453e'}
      strokeWidth={(selected ? 2.5 : 1) * mmPerPixel}
    >
      {type?.Symbol ? (
        <type.Symbol item={item} selected={selected} />
      ) : (
        <>
          <rect x={-width / 2} y={-depth / 2} width={width} height={depth} fill={color ?? '#ddd'} />
          {/* The front. */}
          <path d={`M${-width / 8} ${depth / 2 - depth / 8}h${width / 4}`} />
        </>
      )}
    </g>
  )
}

export function ItemsLayer(props: PlanLayerProps) {
  const { items } = useLevel()
  return Object.entries(items)
    .sort(([, a], [, b]) => a.position.y - b.position.y)
    .map(([id, item]) => <ItemSymbol key={id} id={id} item={item} {...props} />)
}
