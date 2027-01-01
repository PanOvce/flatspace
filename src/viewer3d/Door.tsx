import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { Group } from 'three'
import { type Id, type Opening, toMetres } from '@/contracts'
import { editorStore, paint, select, useEditor } from '@/core'
import { MAX_FRAME } from './Controls'
import type { FlatOpening } from './flat'
import { onClick, selectOnClick, TRIM, useBuilt, useMaterials } from './mesh-hooks'
import { turnDoor } from './motion'
import { doorFrame, doorLeaf, hingeOf } from './openings'

const METAL = { ...paint('#8b8f92'), glossiness: 0.6 }

const toggle = (id: Id) =>
  editorStore.setState(({ openDoors }) => ({ openDoors: { ...openDoors, [id]: !openDoors[id] } }))

export function Door({ id, shape, opening }: { id: Id; shape: FlatOpening; opening: Opening }) {
  const { forPart, forSurface } = useMaterials()
  const invalidate = useThree((state) => state.invalidate)
  const open = useEditor((state) => !!state.openDoors[id])
  const { spec } = shape
  // Keeps its geometry when only its place changed.
  const key = JSON.stringify(spec)
  const { frame, leaf, handle } = useBuilt(
    () => ({ frame: doorFrame(spec), ...doorLeaf(spec) }),
    [key],
  )
  const hinge = hingeOf(spec)
  const goal = open ? shape.angle : 0
  const group = useRef<Group>(null)
  const angle = useRef(goal)
  const moving = useRef(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new goal starts the door moving
  useEffect(() => invalidate(), [goal, invalidate])
  useFrame((_, delta) => {
    if (!group.current) return
    const active = angle.current !== goal
    if (active) {
      angle.current = turnDoor(angle.current, goal, moving.current ? Math.min(delta, MAX_FRAME) : 0)
      invalidate()
    }
    moving.current = active
    group.current.rotation.y = hinge.closed + hinge.sign * angle.current
  })
  return (
    <>
      <mesh
        geometry={frame}
        material={forPart(opening.parts.frame, forSurface(TRIM))}
        onClick={selectOnClick({ kind: 'opening', id, part: 'frame' })}
        castShadow
        receiveShadow
      />
      <group
        ref={group}
        position={[toMetres(hinge.x), 0, toMetres(hinge.z)]}
        onClick={onClick(() => {
          toggle(id)
          select({ kind: 'opening', id, part: 'leaf' })
        })}
      >
        <mesh
          geometry={leaf}
          material={forPart(opening.parts.leaf, forSurface(TRIM))}
          castShadow
          receiveShadow
        />
        <mesh geometry={handle} material={forSurface(METAL)} castShadow receiveShadow />
      </group>
    </>
  )
}
