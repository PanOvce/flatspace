import { useStore } from 'zustand'
import { type Id, leftNormal, type PlanLayerProps, type Point, type WallShape } from '@/contracts'
import { service, useEditor, useLevel, useProject } from '@/core'
import { Dimension, HIGHLIGHT } from '../drawing'
import { add, straightEdges, unit } from '../math'
import { type Stretch, takenStretches, usableStretch } from '../openings'
import { viewport } from '../plan-view'

/** Pixels between a wall and its dimension line. */
const GAP = 13
/** Further out, where the room's own dimension line would be in the way. */
const FAR_GAP = 30

/** Dimension lines one after another beside a wall, split at the given distances along it. */
export function WallDimensions({
  shape,
  thickness,
  stops,
  occupied,
  mmPerPixel,
}: PlanLayerProps & {
  shape: WallShape
  thickness: number
  stops: number[]
  /** Sides where a room shows its own dimensions. */
  occupied: { left: boolean; right: boolean }
}) {
  const [from, to] = shape.ends
  const direction = unit(from, to)
  // A side without a room is the clearest place.
  const sign = occupied.left && !occupied.right ? -1 : 1
  const gap = occupied.left && occupied.right ? FAR_GAP : GAP
  const at = (along: number) => add(from, direction, along)
  return stops.slice(1).map((stop, i) => {
    const start = stops[i] ?? 0
    return (
      <Dimension
        key={`${start}-${stop}`}
        from={at(start)}
        to={at(stop)}
        offset={sign * (gap + thickness / 2 / mmPerPixel)}
        color={HIGHLIGHT}
        mmPerPixel={mmPerPixel}
      />
    )
  })
}

/** Both ends of the wall and both edges of every opening. */
export const stopsOf = (usable: Stretch, openings: Stretch[]) => [
  ...new Set([usable.start, ...openings.flatMap(({ start, end }) => [start, end]), usable.end]),
]

/** Which sides of a wall belong to a room. */
export function useRoomSides() {
  const { rooms } = useLevel()
  const sides = new Set(
    Object.values(rooms).flatMap((room) =>
      room.wallSides.map(({ wallId, side }) => `${wallId}:${side}`),
    ),
  )
  return (wallId: Id) => ({
    left: sides.has(`${wallId}:left`),
    right: sides.has(`${wallId}:right`),
  })
}

const keyOf = (a: Point, b: Point) => `${a.x},${a.y},${b.x},${b.y}`

export function DimensionsLayer({ mmPerPixel }: PlanLayerProps) {
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const selection = useEditor((state) => state.selection)
  const visible = useStore(viewport, (state) => state.dimensions)
  const sidesOf = useRoomSides()
  const geometry = service('geometry')
  const shapes = geometry.wallShapes(level, defaults)
  const only = selection.length === 1 ? selection[0] : undefined
  const opening = only?.kind === 'opening' ? level.openings[only.id] : undefined
  const chosen = opening?.wallId ?? (only?.kind === 'wall' ? only.id : undefined)
  const shape = chosen ? shapes[chosen] : undefined
  const usable = shape && usableStretch(shape)
  return (
    <>
      {visible &&
        Object.values(geometry.roomShapes(level))
          .flatMap(({ outline, holes }) => [outline, ...holes])
          .flatMap(straightEdges)
          .map(([a, b]) => (
            // Outlines run counter-clockwise, so the room is on the left.
            <Dimension key={keyOf(a, b)} from={a} to={b} offset={GAP} mmPerPixel={mmPerPixel} />
          ))}
      {visible &&
        Object.values(shapes).map(({ wallId, ends: [from, to] }) => {
          const sides = sidesOf(wallId)
          if (sides.left || sides.right || wallId === chosen) return null
          const half = (level.walls[wallId]?.thickness ?? 0) / 2
          const normal = leftNormal(from, to)
          return (
            <Dimension
              key={wallId}
              from={add(from, normal, half)}
              to={add(to, normal, half)}
              offset={GAP}
              mmPerPixel={mmPerPixel}
            />
          )
        })}
      {shape && usable && (
        <WallDimensions
          shape={shape}
          thickness={level.walls[shape.wallId]?.thickness ?? 0}
          stops={stopsOf(
            usable,
            opening
              ? [{ start: opening.offset, end: opening.offset + opening.width }]
              : takenStretches(level, shape.wallId),
          )}
          occupied={sidesOf(shape.wallId)}
          mmPerPixel={mmPerPixel}
        />
      )}
    </>
  )
}
