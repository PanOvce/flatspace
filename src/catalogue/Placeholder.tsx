import type { ItemViewProps } from '@/contracts'
import { toMetres } from '@/contracts'
import { service } from '@/core'

/** A plain box of the item's size. */
export function Placeholder({ item }: ItemViewProps) {
  const { x, y, z } = item.size
  return (
    <mesh
      position={[0, toMetres(y) / 2, 0]}
      material={service('materials').forPart(item.parts.body)}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[toMetres(x), toMetres(y), toMetres(z)]} />
    </mesh>
  )
}
