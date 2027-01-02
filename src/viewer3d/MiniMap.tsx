import { DropdownMenu } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Id, type Level, type Point, toMetres } from '@/contracts'
import {
  activeLevel,
  projectStore,
  registries,
  service,
  useEditor,
  useLevel,
  useProject,
} from '@/core'
import { goToRoom, onPose, view } from './camera'
import { roomNumber } from './flat'
import { add, unit } from './plane'
import { footprint } from './spots'

const SIZE = 190
const MARGIN = 300

const path = (...polygons: Point[][]) =>
  polygons.map((points) => `M${points.map((p) => `${p.x} ${p.y}`).join('L')}Z`).join('')

export function useRoomName() {
  const { t } = useTranslation()
  return (level: Level, id: Id) =>
    level.rooms[id]?.name || t('viewer3d:unnamedRoom', { number: roomNumber(level, id) })
}

const roomHere = () => {
  const { pose } = view
  const level = activeLevel(projectStore.getState().project)
  return pose && service('geometry').roomAt(level, { x: pose.position.x, y: pose.position.z })
}

/** The room the camera is in. */
function useCurrentRoom() {
  const level = useLevel()
  const [room, setRoom] = useState(roomHere)
  // biome-ignore lint/correctness/useExhaustiveDependencies: rooms change with the level
  useEffect(() => {
    const update = () => setRoom(roomHere())
    update()
    return onPose(update)
  }, [level])
  return room
}

function Marker({ scale }: { scale: number }) {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => {
    // Straight to the element: this runs for every frame while moving.
    const update = () => {
      if (!view.pose) return
      const { position, yaw } = view.pose
      ref.current?.setAttribute(
        'transform',
        `translate(${position.x.toFixed(1)} ${position.z.toFixed(1)}) rotate(${(-yaw).toFixed(1)}) scale(${scale})`,
      )
    }
    update()
    return onPose(update)
  }, [scale])
  return (
    <g ref={ref} data-marker="">
      <path d="M0 0L-19 -28A34 34 0 0 1 19 -28Z" fill="var(--color-accent)" opacity="0.3" />
      <circle r="6" fill="var(--color-accent)" stroke="#fff" strokeWidth="2" />
    </g>
  )
}

function FlatMap() {
  const { t } = useTranslation()
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const geometry = service('geometry')
  const walls = Object.values(geometry.wallShapes(level, defaults))
  const points = walls.flatMap(({ outline }) => outline)
  if (!points.length) return null
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)]
  const [x, y] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN]
  const [width, height] = [Math.max(...xs) + MARGIN - x, Math.max(...ys) + MARGIN - y]
  const mmPerPixel = Math.max(width, height) / SIZE
  return (
    <svg
      role="img"
      aria-label={t('viewer3d:map')}
      viewBox={`${x} ${y} ${width} ${height}`}
      width={width / mmPerPixel}
      height={height / mmPerPixel}
      className="mx-auto block"
    >
      {Object.values(geometry.roomShapes(level)).map(({ roomId, outline, holes }) => (
        <path
          key={roomId}
          d={path(outline, ...holes)}
          fillRule="evenodd"
          fill="var(--color-fill-strong)"
        />
      ))}
      {Object.entries(level.items).map(([id, item]) => {
        const { source } = item
        const flat =
          source.kind === 'catalogue' && registries.itemTypes.get(source.typeId)?.solid === false
        return !flat && <path key={id} d={path(footprint(item))} fill="var(--color-low-wall)" />
      })}
      {walls.map(({ wallId, outline }) => (
        <path key={wallId} d={path(outline)} fill="var(--color-wall)" />
      ))}
      {Object.entries(level.openings).map(([id, { wallId, offset, width: wide, kind }]) => {
        const wall = level.walls[wallId]
        const shape = walls.find((entry) => entry.wallId === wallId)
        if (!wall || !shape) return null
        const direction = unit(...shape.ends)
        const a = add(shape.ends[0], direction, offset)
        const b = add(a, direction, wide)
        return (
          <path
            key={id}
            d={`M${a.x} ${a.y}L${b.x} ${b.y}`}
            stroke={kind === 'window' ? 'var(--color-glass)' : 'var(--color-fill-strong)'}
            strokeWidth={wall.thickness + 10}
          />
        )
      })}
      {Object.entries(level.columns).map(([id, { position, size, rotation }]) => (
        <rect
          key={id}
          x={-size.x / 2}
          y={-size.z / 2}
          width={size.x}
          height={size.z}
          transform={`translate(${position.x} ${position.y}) rotate(${-rotation})`}
          fill="var(--color-wall)"
        />
      ))}
      <Marker scale={mmPerPixel} />
    </svg>
  )
}

function RoomMenu() {
  const { t } = useTranslation()
  const level = useLevel()
  const name = useRoomName()
  const here = useCurrentRoom()
  const rooms = Object.keys(level.rooms)
  if (!rooms.length) return null
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={t('viewer3d:goToRoom')}
        className="flex w-full items-center justify-between gap-3 rounded-lg bg-fill px-3 py-2 font-medium outline-offset-2 hover:bg-fill-strong focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span data-current-room="" className="truncate">
          {here ? name(level, here) : t('viewer3d:noRoom')}
        </span>
        <svg viewBox="0 0 10 6" aria-hidden="true" className="w-2.5 shrink-0">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          align="start"
          sideOffset={6}
          // Otherwise the arrow keys would open the menu again instead of walking.
          onCloseAutoFocus={(event) => event.preventDefault()}
          className="z-10 max-h-80 min-w-48 overflow-y-auto rounded-xl bg-panel p-1.5 text-ink text-sm shadow-black/15 shadow-lg"
        >
          {rooms.map((id) => (
            <DropdownMenu.Item
              key={id}
              onSelect={() => goToRoom(id)}
              className="cursor-pointer rounded-lg px-3 py-2 outline-none data-[highlighted]:bg-fill"
            >
              {name(level, id)}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

/** Tells screen readers what was clicked; everyone else sees the lines round it. */
export function SelectionStatus() {
  const { t } = useTranslation()
  const name = useRoomName()
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const [first] = useEditor((state) => state.selection)
  const describe = () => {
    if (!first) return ''
    if (first.kind === 'room') {
      return t(`viewer3d:selected.${first.surface ?? 'room'}`, { room: name(level, first.id) })
    }
    if (first.kind === 'opening') {
      return t(`viewer3d:selected.${level.openings[first.id]?.kind ?? 'opening'}`)
    }
    if (first.kind === 'item') {
      const item = level.items[first.id]
      const type = item?.source.kind === 'catalogue' && registries.itemTypes.get(item.source.typeId)
      return t('viewer3d:selected.item', {
        item: item?.name || (type ? t(type.label) : t('viewer3d:model')),
      })
    }
    if (first.kind === 'column' || !first.side) return t(`viewer3d:selected.${first.kind}`)
    const shape = service('geometry').wallShapes(level, defaults)[first.id]
    const room = Object.entries(level.rooms).find(([, { wallSides }]) =>
      wallSides.some(({ wallId, side }) => wallId === first.id && side === first.side),
    )?.[0]
    const length = toMetres(shape?.length ?? 0).toFixed(2)
    return room
      ? t('viewer3d:selected.wallIn', { room: name(level, room), length })
      : t('viewer3d:selected.wallOutside', { length })
  }
  return (
    <p role="status" data-selection="" className="sr-only">
      {describe()}
    </p>
  )
}

export function MiniMap() {
  const { walls } = useLevel()
  if (!Object.keys(walls).length) return null
  return (
    <div className="fs-map absolute bottom-2.5 left-2.5 flex flex-col gap-2 rounded-2xl bg-panel p-2 shadow-black/10 shadow-lg">
      <FlatMap />
      <RoomMenu />
    </div>
  )
}
