/** The flat itself: walls, floors, ceilings, openings, columns and skirting boards. */
import { memo } from 'react'
import { MeshBasicMaterial } from 'three'
import {
  type Column,
  type Id,
  type Opening,
  type Point,
  planToWorld,
  type Room,
  type Selection,
  type SurfaceFinish,
  toRadians,
  type Wall,
  worldToPlan,
} from '@/contracts'
import { activeLevel, paint, projectStore, select, useLevel, useProject } from '@/core'
import { Door } from './Door'
import { type Flat, type FlatGap, type FlatOpening, type FlatWall, flatOf, openingAt } from './flat'
import { MeshBuilder } from './mesh-builder'
import { onClick, selectOnClick, TRIM, useBuilt, useMaterials } from './mesh-hooks'
import { columnGeometry, glass, windowParts } from './openings'
import { type Board, skirtingGeometry } from './skirting'
import { onFloor, onWall } from './surface-looks'
import { WALL_SLOTS, wallGeometry, wallTarget } from './walls'

const BARE_FLOOR = paint('#b5b0a6')
const WALL_TOP = paint('#8d8b85')

export function useFlat(): Flat {
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  return flatOf(level, defaults)
}

type WallProps = { id: Id; shape: FlatWall; wall: Wall }

const WallMesh = memo(({ id, shape, wall }: WallProps) => {
  const { forSurface } = useMaterials()
  const { left, right } = wall
  const { geometry } = useBuilt(
    () => ({ geometry: wallGeometry(shape.shape, left.zones, right.zones) }),
    [shape.shape, left.zones, right.zones],
  )
  const edge = wall[shape.edge].base
  const uses = [left.base, right.base, edge, shape.low ? edge : WALL_TOP]
  uses.push(...left.zones.map(({ use }) => use), ...right.zones.map(({ use }) => use))
  return (
    <mesh
      geometry={geometry}
      material={uses.map((use) => forSurface(onWall(use)))}
      onClick={onClick(({ face, point }) => {
        const slot = face?.materialIndex ?? WALL_SLOTS.edge
        if (slot === WALL_SLOTS.edge || slot === WALL_SLOTS.top) {
          const { project } = projectStore.getState()
          const level = activeLevel(project)
          const opening = openingAt(
            flatOf(level, project.defaults),
            level,
            id,
            worldToPlan(point),
            point.y * 1000,
          )
          select(
            opening ? { kind: 'opening', id: opening } : { kind: 'wall', id, side: shape.edge },
          )
          return
        }
        select({ kind: 'wall', id, ...wallTarget(slot, left.zones.length) })
      })}
      castShadow
      receiveShadow
    />
  )
})

const noHoles: Point[][] = []

const LevelSurface = memo(
  ({
    outline,
    holes = noHoles,
    height,
    facing,
    finish,
    selection,
  }: {
    outline: Point[]
    holes?: Point[][]
    height: number
    facing: 'up' | 'down'
    finish: SurfaceFinish
    selection: Selection
  }) => {
    const { forSurface } = useMaterials()
    const { geometry } = useBuilt(() => {
      const builder = new MeshBuilder()
      builder.flat(0, outline, holes, height, facing, { zones: { slot: 1, list: finish.zones } })
      return { geometry: builder.build() }
    }, [outline, holes, height, facing, finish.zones])
    return (
      <mesh
        geometry={geometry}
        material={[finish.base, ...finish.zones.map(({ use }) => use)].map((use) =>
          forSurface(facing === 'up' ? onFloor(use) : onWall(use)),
        )}
        onClick={selectOnClick(selection)}
        // The ceiling keeps the sun out. A floor has nothing below it to shade.
        castShadow={facing === 'down'}
        receiveShadow
      />
    )
  },
)

const bareFloor: SurfaceFinish = { base: BARE_FLOOR, zones: [] }

function Gap({ gap, rooms }: { gap: FlatGap; rooms: Record<Id, Room> }) {
  const { forSurface } = useMaterials()
  const { target, floor, ceiling, steps } = gap
  const built = useBuilt(() => {
    const builder = new MeshBuilder()
    steps.forEach(({ left, right, bottom, top }, i) => {
      builder.panel(i, left, right, [bottom, top])
    })
    return { geometry: builder.build() }
  }, [steps])
  const ceilingFinish = ceiling && rooms[ceiling.roomId]?.ceiling
  return (
    <>
      {floor && (
        <LevelSurface
          outline={floor.outline}
          height={0}
          facing="up"
          finish={(floor.roomId && rooms[floor.roomId]?.floor) || bareFloor}
          selection={target}
        />
      )}
      {ceiling && ceilingFinish && (
        <LevelSurface
          outline={ceiling.outline}
          height={ceiling.height}
          facing="down"
          finish={ceilingFinish}
          selection={{ kind: 'room', id: ceiling.roomId, surface: 'ceiling' }}
        />
      )}
      {steps.length > 0 && (
        <mesh
          geometry={built.geometry}
          material={steps.map(({ roomId }) =>
            forSurface(onWall(rooms[roomId]?.ceiling.base ?? TRIM)),
          )}
          castShadow
          receiveShadow
        />
      )}
    </>
  )
}

const Skirting = memo(({ boards }: { boards: Board[] }) => {
  const { forSurface } = useMaterials()
  const { geometry } = useBuilt(() => ({ geometry: skirtingGeometry(boards) }), [boards])
  return <mesh geometry={geometry} material={forSurface(TRIM)} receiveShadow />
})

function Window({ id, shape, opening }: { id: Id; shape: FlatOpening; opening: Opening }) {
  const { forPart, forSurface } = useMaterials()
  // Keeps its geometry when only its place changed.
  const key = JSON.stringify(shape.spec)
  const { frame, pane } = useBuilt(() => windowParts(shape.spec), [key])
  return (
    <>
      <mesh
        geometry={frame}
        material={forPart(opening.parts.frame, forSurface(TRIM))}
        onClick={selectOnClick({ kind: 'opening', id, part: 'frame' })}
        castShadow
        receiveShadow
      />
      {/* No shadow: the sun has to come in. */}
      <mesh
        geometry={pane}
        material={glass}
        onClick={selectOnClick({ kind: 'opening', id })}
        dispose={null}
      />
    </>
  )
}

const OpeningObject = memo(
  ({ id, shape, opening }: { id: Id; shape: FlatOpening; opening: Opening }) => {
    if (shape.spec.kind === 'opening') return null
    const { at, direction } = shape
    const Kind = shape.spec.kind === 'door' ? Door : Window
    return (
      <group position={planToWorld(at)} rotation-y={Math.atan2(-direction.y, direction.x)}>
        <Kind id={id} shape={shape} opening={opening} />
      </group>
    )
  },
)

const ROOF_GAP = 100
const shadowOnly = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })

/**
 * An invisible roof that only casts a shadow. Ceilings have no thickness, and shadows start a few
 * centimetres behind what casts them, so the sun would shine in along the top of the walls.
 */
const Roof = memo(({ walls, rooms }: Pick<Flat, 'walls' | 'rooms'>) => {
  const { geometry } = useBuilt(() => {
    const builder = new MeshBuilder()
    for (const { shape, low } of Object.values(walls)) {
      if (!low) builder.flat(0, shape.outline, [], shape.height + ROOF_GAP, 'down')
    }
    for (const { outline, holes, height } of Object.values(rooms)) {
      builder.flat(0, outline, holes, height + ROOF_GAP, 'down')
    }
    return { geometry: builder.build() }
  }, [walls, rooms])
  return <mesh geometry={geometry} material={shadowOnly} castShadow />
})

const ColumnMesh = memo(({ id, column }: { id: Id; column: Column }) => {
  const { forSurface } = useMaterials()
  const { position, size, rotation, finish } = column
  const { geometry } = useBuilt(
    () => ({ geometry: columnGeometry(size, finish.zones) }),
    [size, finish.zones],
  )
  return (
    <mesh
      position={planToWorld(position)}
      rotation-y={toRadians(rotation)}
      geometry={geometry}
      material={[finish.base, ...finish.zones.map(({ use }) => use)].map((use) =>
        forSurface(onWall(use)),
      )}
      onClick={selectOnClick({ kind: 'column', id })}
      castShadow
      receiveShadow
    />
  )
})

export function FlatLayer() {
  const level = useLevel()
  const flat = useFlat()
  return (
    <>
      {Object.entries(flat.walls).map(([id, shape]) => {
        const wall = level.walls[id]
        return wall && <WallMesh key={id} id={id} shape={shape} wall={wall} />
      })}
      {Object.entries(flat.rooms).map(([id, { outline, holes, height }]) => {
        const room = level.rooms[id]
        if (!room) return null
        const shared = { outline, holes }
        return (
          <group key={id}>
            <LevelSurface
              {...shared}
              height={0}
              facing="up"
              finish={room.floor}
              selection={{ kind: 'room', id, surface: 'floor' }}
            />
            <LevelSurface
              {...shared}
              height={height}
              facing="down"
              finish={room.ceiling}
              selection={{ kind: 'room', id, surface: 'ceiling' }}
            />
          </group>
        )
      })}
      <Roof walls={flat.walls} rooms={flat.rooms} />
      {Object.entries(flat.skirting).map(([id, { boards }]) => (
        <Skirting key={id} boards={boards} />
      ))}
      {Object.entries(flat.gaps).map(([id, gap]) => (
        <Gap key={id} gap={gap} rooms={level.rooms} />
      ))}
      {Object.entries(flat.openings).map(([id, shape]) => {
        const opening = level.openings[id]
        return opening && <OpeningObject key={id} id={id} shape={shape} opening={opening} />
      })}
      {Object.entries(level.columns).map(([id, column]) => (
        <ColumnMesh key={id} id={id} column={column} />
      ))}
    </>
  )
}
