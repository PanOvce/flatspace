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

type Glow = NonNullable<GeneratedType['glow']>[string]
type PieceProps = { item: Item; id: string; geometry: BufferGeometry; part?: Part; glow?: Glow }

function Piece({ id, geometry, material, part, glow }: PieceProps & { material: Material }) {
  return (
    <mesh
      geometry={geometry}
      material={material}
      // The 3D view reads which part was clicked from here.
      userData={part ? { part: id } : {}}
      // A lamp's light is inside the part that glows.
      castShadow={!material.transparent && !glow}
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
  const plain = shade ? withShade(material) : material
  return props.glow && item.lightOn !== false ? (
    <GlowingPiece {...props} glow={props.glow} material={plain} />
  ) : (
    <Piece {...props} material={plain} />
  )
}

/** The same material, with light behind it. Keeps whatever colour or cloth was chosen. */
function GlowingPiece(props: PieceProps & { material: Material; glow: Glow }) {
  const { material, glow } = props
  const lit = useShared(
    `glow:${material.uuid}:${glow.color}:${glow.intensity}`,
    () => {
      const copy = material.clone() as MeshStandardMaterial
      copy.emissive.set(glow.color).multiply(copy.color)
      copy.emissiveMap = copy.map
      copy.emissiveIntensity = glow.intensity
      return copy
    },
    // The textures belong to the library.
    (copy) => copy.dispose(),
  )
  return <Piece {...props} material={lit} />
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
    const props = { item, id, geometry, part, glow: type.glow?.[id] }
    return create ? (
      <OwnPiece key={id} {...props} typeId={type.id} create={create} />
    ) : (
      <PlainPiece key={id} {...props} />
    )
  })
}
