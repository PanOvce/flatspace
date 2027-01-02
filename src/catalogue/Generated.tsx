import type { BufferGeometry, Material, MeshStandardMaterial } from 'three'
import { type Item, toMetres } from '@/contracts'
import { service } from '@/core'
import { currentFinish, startUse } from './finishes'
import { optionValues } from './options'
import type { GeneratedType, Part, Shapes } from './starter-type'
import { useShared } from './use-shared'

const disposeShapes = (shapes: Shapes) => {
  for (const shape of Object.values(shapes)) shape.dispose()
}
function disposeMaterial(material: Material) {
  ;(material as MeshStandardMaterial).map?.dispose()
  material.dispose()
}

type PieceProps = { item: Item; id: string; geometry: BufferGeometry; part?: Part }

function Piece({ id, geometry, material, part }: PieceProps & { material: Material }) {
  return (
    <mesh
      geometry={geometry}
      material={material}
      // The 3D view reads which part was clicked from here.
      userData={part ? { part: id } : {}}
      castShadow={!material.transparent}
      receiveShadow
    />
  )
}

/** A part made of one material from the library. */
function PlainPiece(props: PieceProps) {
  const { part, item, id } = props
  const { forPart, forSurface, withShade } = service('materials')
  const original = forSurface(startUse(part ?? { id, label: '' }))
  const material = forPart(currentFinish(item.parts[id], part), original)
  const shade = props.geometry.hasAttribute('color')
  return <Piece {...props} material={shade ? withShade(material) : material} />
}

/** A part with a look of its own, such as leaves or a picture. Only real parts can be coloured. */
function OwnPiece(props: PieceProps & { typeId: string; create: () => Material }) {
  const original = useShared(`${props.typeId}:${props.id}`, props.create, disposeMaterial)
  const material = props.part
    ? service('materials').forPart(props.item.parts[props.id], original)
    : original
  return <Piece {...props} material={material} />
}

export function GeneratedModel({ type, item }: { type: GeneratedType; item: Item }) {
  const size = {
    x: toMetres(item.size.x),
    y: toMetres(item.size.y),
    z: toMetres(item.size.z),
  }
  const options = optionValues(type.options, item)
  const shapes = useShared(
    JSON.stringify([type.id, size, options]),
    () => type.build(size, options),
    disposeShapes,
  )
  return Object.entries(shapes).map(([id, geometry]) => {
    const part = type.parts.find((entry) => entry.id === id)
    const create = type.materials?.[id]
    const props = { item, id, geometry, part }
    return create ? (
      <OwnPiece key={id} {...props} typeId={type.id} create={create} />
    ) : (
      <PlainPiece key={id} {...props} />
    )
  })
}
