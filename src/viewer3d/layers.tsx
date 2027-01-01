/** STAND-IN (package C): the flat and its items. No doors, window panes or columns yet. */
import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import type { BufferGeometry } from 'three'
import {
  type Id,
  type Item,
  type Level,
  type RoomShape,
  type Selection,
  toMetres,
  toRadians,
  vecToWorld,
  type WallShape,
} from '@/contracts'
import { paint, registries, select, service, useIsSelected, useLevel, useProject } from '@/core'
import { flatGeometry, wallGeometry } from './meshes'

const DRAG_PIXELS = 4

/** Selects on a click, but not at the end of looking around. */
const selectOnClick = (selection: Selection) => (event: ThreeEvent<MouseEvent>) => {
  if (event.delta > DRAG_PIXELS) return
  event.stopPropagation()
  select(selection)
}

function useGeometry(create: () => BufferGeometry, inputs: unknown[]) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the caller lists the inputs
  const geometry = useMemo(create, inputs)
  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}

function WallMesh({ shape, level }: { shape: WallShape; level: Level }) {
  const geometry = useGeometry(() => wallGeometry(shape), [shape])
  const wall = level.walls[shape.wallId]
  if (!wall) return null
  const { forSurface } = service('materials')
  return (
    <mesh
      geometry={geometry}
      material={[
        forSurface(wall.left.base),
        forSurface(wall.right.base),
        forSurface(paint('#e9e6df')),
      ]}
      onClick={selectOnClick({ kind: 'wall', id: shape.wallId })}
      receiveShadow
    />
  )
}

function RoomMeshes({ shape, level }: { shape: RoomShape; level: Level }) {
  const room = level.rooms[shape.roomId]
  const ceilingHeight = room?.ceilingHeight ?? 0
  const floor = useGeometry(() => flatGeometry(shape.outline, shape.holes, 0, 'up'), [shape])
  const ceiling = useGeometry(
    () => flatGeometry(shape.outline, shape.holes, ceilingHeight, 'down'),
    [shape, ceilingHeight],
  )
  if (!room) return null
  const { forSurface } = service('materials')
  return (
    <>
      <mesh
        geometry={floor}
        material={forSurface(room.floor.base)}
        onClick={selectOnClick({ kind: 'room', id: shape.roomId, surface: 'floor' })}
        receiveShadow
      />
      <mesh geometry={ceiling} material={forSurface(room.ceiling.base)} />
    </>
  )
}

export function FlatLayer() {
  const level = useLevel()
  const defaults = useProject((project) => project.defaults)
  const geometry = service('geometry')
  return (
    <>
      {Object.values(geometry.wallShapes(level, defaults)).map((shape) => (
        <WallMesh key={shape.wallId} shape={shape} level={level} />
      ))}
      {Object.values(geometry.roomShapes(level)).map((shape) => (
        <RoomMeshes key={shape.roomId} shape={shape} level={level} />
      ))}
    </>
  )
}

function ItemObject({ id, item }: { id: Id; item: Item }) {
  const selected = useIsSelected('item', id)
  const { x, y, z } = item.size
  const typeId = item.source.kind === 'catalogue' ? item.source.typeId : 'catalogue.placeholder'
  const type = registries.itemTypes.get(typeId)
  return (
    <group
      position={vecToWorld(item.position)}
      rotation-y={toRadians(item.rotationY)}
      onClick={selectOnClick({ kind: 'item', id })}
    >
      {type && <type.Model item={item} selected={selected} />}
      {selected && (
        <mesh position-y={toMetres(y) / 2} raycast={() => null}>
          <boxGeometry args={[toMetres(x) + 0.02, toMetres(y) + 0.02, toMetres(z) + 0.02]} />
          <meshBasicMaterial color="#ea5a24" wireframe />
        </mesh>
      )}
    </group>
  )
}

export function ItemsLayer() {
  const { items } = useLevel()
  return Object.entries(items).map(([id, item]) => <ItemObject key={id} id={id} item={item} />)
}
