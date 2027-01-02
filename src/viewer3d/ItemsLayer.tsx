import { type ThreeEvent, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo, useState } from 'react'
import { Box3, type Material, Mesh, type Object3D, Texture, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import {
  type Id,
  type Item,
  type ItemType,
  type ItemViewProps,
  toMetres,
  toRadians,
  vecToWorld,
} from '@/contracts'
import { paint, registries, select, service, useIsSelected, useLevel, useRegistry } from '@/core'
import { onClick, useMaterials } from './mesh-hooks'

const UNKNOWN = paint('#b9c4c9')

/** Stands in for a model that is loading or can't be shown. */
function PlainBox({ item }: { item: Item }) {
  const [x, y, z] = vecToWorld(item.size)
  return (
    <mesh position-y={y / 2} material={useMaterials().forSurface(UNKNOWN)} castShadow receiveShadow>
      <boxGeometry args={[x, y, z]} />
    </mesh>
  )
}

// Replacement finishes can share one unnamed material across several original parts.
const originals = new WeakMap<Mesh, Material | Material[]>()

export function pickedMaterial(mesh: Mesh, index: number) {
  const material = originals.get(mesh) ?? mesh.material
  return Array.isArray(material) ? material[index] : material
}

/** A copy of a shared model with the item's own colours. Its geometry stays shared. */
export function dress(source: Object3D, parts: Item['parts'], forPart: Recolour) {
  const object = clone(source)
  const recolour = (material: Material) => forPart(parts[material.name], material)
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    child.castShadow = true
    child.receiveShadow = true
    originals.set(child, child.material)
    child.material = Array.isArray(child.material)
      ? child.material.map(recolour)
      : recolour(child.material)
  })
  return object
}
type Recolour = ReturnType<typeof useMaterials>['forPart']

const users = new WeakMap<Object3D, number>()

/** Frees the graphics memory of a model that nothing shows any more. */
function useSource(source: Object3D | undefined) {
  useEffect(() => {
    if (!source) return
    users.set(source, (users.get(source) ?? 0) + 1)
    return () => {
      const left = (users.get(source) ?? 1) - 1
      users.set(source, left)
      if (left) return
      source.traverse((child) => {
        if (!(child instanceof Mesh)) return
        child.geometry.dispose()
        for (const material of [child.material].flat()) {
          for (const value of Object.values(material)) {
            if (value instanceof Texture) value.dispose()
          }
          material.dispose()
        }
      })
    }
  }, [source])
}

function ImportedModel({ assetId, item }: { assetId: Id; item: Item }) {
  const { forPart } = useMaterials()
  const invalidate = useThree((state) => state.invalidate)
  const [loaded, setLoaded] = useState<{ assetId: Id; source: Object3D; size: Vector3 }>()
  useEffect(() => {
    let wanted = true
    service('models')
      .load(assetId)
      .then((source) => {
        if (!wanted) return
        const size = new Box3().setFromObject(source).getSize(new Vector3())
        setLoaded({ assetId, source, size })
        invalidate()
      })
      // The plain box stays. The models module tells the user what is wrong with a file.
      .catch((error: unknown) => console.warn(`Can't show the model ${assetId}`, error))
    return () => {
      wanted = false
    }
  }, [assetId, invalidate])
  const source = loaded?.assetId === assetId ? loaded.source : undefined
  useSource(source)
  const object = useMemo(
    () => source && dress(source, item.parts, forPart),
    [source, item.parts, forPart],
  )
  if (!object || !loaded) return <PlainBox item={item} />
  const scale = (axis: 'x' | 'y' | 'z') => toMetres(item.size[axis]) / (loaded.size[axis] || 1)
  return (
    <group scale={[scale('x'), scale('y'), scale('z')]}>
      <primitive object={object} />
    </group>
  )
}

/**
 * The part that was clicked: `userData.part` of the mesh or something around it, the material's
 * name in an imported model, or the only part there is.
 */
export function partOf(
  hit: Object3D,
  material: Material | undefined,
  item: Item,
  type: ItemType | undefined,
): string | undefined {
  if (item.source.kind === 'model') return material?.name || undefined
  for (let object: Object3D | null = hit; object; object = object.parent) {
    const { part } = object.userData
    if (typeof part === 'string') return part
  }
  return type?.parts.length === 1 ? type.parts[0]?.id : undefined
}

const ItemModel = memo(({ item, selected }: ItemViewProps) => {
  useRegistry('itemTypes')
  const { source } = item
  if (source.kind === 'model') return <ImportedModel assetId={source.assetId} item={item} />
  const type = registries.itemTypes.get(source.typeId)
  return type ? <type.Model item={item} selected={selected} /> : <PlainBox item={item} />
})

const ItemObject = memo(({ id, item }: { id: Id; item: Item }) => {
  const selected = useIsSelected('item', id)
  const pick = ({ object, face }: ThreeEvent<MouseEvent>) => {
    const type =
      item.source.kind === 'catalogue' ? registries.itemTypes.get(item.source.typeId) : undefined
    const used =
      object instanceof Mesh ? pickedMaterial(object, face?.materialIndex ?? 0) : undefined
    const part = partOf(object, used, item, type)
    select({ kind: 'item', id, ...(part && { part }) })
  }
  return (
    <group
      userData={{ itemId: id }}
      position={vecToWorld(item.position)}
      rotation-y={toRadians(item.rotationY)}
      onClick={onClick(pick)}
    >
      <ItemModel item={item} selected={selected} />
    </group>
  )
})

export function ItemsLayer() {
  const { items } = useLevel()
  return Object.entries(items).map(([id, item]) => <ItemObject key={id} id={id} item={item} />)
}
