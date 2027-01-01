import { useEffect, useState } from 'react'
import { type Item, type ItemViewProps, toMetres, type Vec3 } from '@/contracts'
import { paint, service } from '@/core'
import { loadedModel, type ModelPart, requestModel } from './model-files'
import { board, projectUv } from './shapes'
import type { ReadyMadeType } from './starter-type'
import { useShared } from './use-shared'

type PartProps = { part: ModelPart; item: Item; type: ReadyMadeType; scale: Vec3 }

/** The part as it is in the file, perhaps with another tint. */
function OriginalPart({ part, item, type, scale }: PartProps) {
  const glow = type.glow?.[part.id]
  const lit = item.lightOn !== false
  const material = useShared(
    `${type.file}:${part.id}:${glow && lit ? 'lit' : 'unlit'}`,
    () => {
      const copy = part.material.clone()
      if (glow?.color) copy.emissive.set(glow.color)
      copy.emissiveIntensity = glow && lit ? glow.intensity : 0
      return copy
    },
    (copy) => copy.dispose(),
  )
  return (
    <mesh
      geometry={part.geometry}
      material={service('materials').forPart(item.parts[part.id], material)}
      scale={[scale.x, scale.y, scale.z]}
      userData={{ part: part.id }}
      // A lamp's light is inside the glowing part, which must not keep it in.
      castShadow={!glow}
      receiveShadow
    />
  )
}

/** The part in another material. That needs texture coordinates in metres at the item's size. */
function ResurfacedPart({ part, item, type, scale }: PartProps) {
  const geometry = useShared(
    `${type.file}:${part.id}:${JSON.stringify(scale)}`,
    () => projectUv(part.geometry.toNonIndexed().scale(scale.x, scale.y, scale.z)),
    (copy) => copy.dispose(),
  )
  return (
    <mesh
      geometry={geometry}
      material={service('materials').forPart(item.parts[part.id], part.material)}
      userData={{ part: part.id }}
      castShadow={!type.glow?.[part.id]}
      receiveShadow
    />
  )
}

/** Shown if the file can't be loaded, for example without a connection. */
function MissingModel({ item }: { item: Item }) {
  const { x, y, z } = item.size
  const geometry = useShared(
    `missing:${x}:${y}:${z}`,
    () => board(toMetres(x), toMetres(y), toMetres(z)),
    (copy) => copy.dispose(),
  )
  return <mesh geometry={geometry} material={service('materials').forSurface(paint('#b9c4c9'))} />
}

export function createReadyMadeModel(type: ReadyMadeType) {
  return function ReadyMadeModel({ item }: ItemViewProps) {
    const [parts, setParts] = useState(() => loadedModel(type.file))
    const [failed, setFailed] = useState(false)
    useEffect(
      () =>
        requestModel(type.file, setParts, (error) => {
          console.error(error)
          setFailed(true)
        }),
      [],
    )
    if (failed) return <MissingModel item={item} />
    const scale = {
      x: item.size.x / type.size.x,
      y: item.size.y / type.size.y,
      z: item.size.z / type.size.z,
    }
    return parts?.map((part) => {
      const Part = item.parts[part.id]?.kind === 'replace' ? ResurfacedPart : OriginalPart
      return <Part key={part.id} part={part} item={item} type={type} scale={scale} />
    })
  }
}
