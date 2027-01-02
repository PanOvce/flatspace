import type { ComponentType } from 'react'
import type { BufferGeometry, Material } from 'three'
import type { ItemType, ItemViewProps, MaterialUse, Vec3 } from '@/contracts'

/** An own setting of a type, saved in `source.params`. */
export type Option = { id: string; label: string } & (
  | { kind: 'number'; min: number; max: number; default: number }
  | { kind: 'boolean'; default: boolean }
)
export type OptionValues = Record<string, number | boolean>

/**
 * `color`: what a new item is coloured with. Without it the part starts with its own material.
 * `finish`: the library material that has this colour. Without it the part is painted.
 * `ownColor`: the average of that material, so that the panel can show it.
 */
export type Part = {
  id: string
  label: string
  color?: string
  ownColor?: string
  finish?: Finish
}
export type Finish = Pick<MaterialUse, 'materialId' | 'glossiness' | 'tileSize'>

/** One merged geometry per part, in metres, standing at the origin with the front facing +z. */
export type Shapes = Record<string, BufferGeometry>

type Common = Pick<ItemType, 'id' | 'label' | 'category' | 'mount' | 'size' | 'light'> & {
  parts: Part[]
  options?: Option[]
  /** Only rugs say false. */
  solid?: boolean
  Symbol?: ComponentType<ItemViewProps>
}

/** Made by code, at exactly the size asked for. */
export type GeneratedType = Common & {
  /** `size` is in metres. Pure, so that items of the same size can share the result. */
  build(size: Vec3, options: OptionValues): Shapes
  /** Materials of shapes that aren't simply painted. Shared by all items of the type. */
  materials?: Record<string, () => Material>
  /** Lamps: how brightly these parts shine while the light is on. They cast no shadow. */
  glow?: Record<string, { color: string; intensity: number }>
}

/** A file in `public/assets/catalogue`, with a material named after each part. */
export type ReadyMadeType = Common & {
  file: string
  /** Brightness of the parts that glow while the light is on. Opaque ones still cast shadows. */
  glow?: Record<string, { color?: string; intensity: number; opaque?: boolean }>
}

export type StarterType = GeneratedType | ReadyMadeType
