import { invalidate } from '@react-three/fiber'
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  Matrix3,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three'
import { type MaterialsService, type MaterialUse, toMetres, toRadians } from '@/contracts'
import { PAINT, projectStore, registries } from '@/core'
import { type Look, looks } from './library'
import { type Pattern, render } from './patterns'
import { photo } from './photo'

const cache = new Map<string, MeshStandardMaterial>()
const tinted = new WeakMap<Material, Map<string, Material>>()
/** Keeps floors sharp where they are seen at a low angle. Graphics cards use less if they must. */
const ANISOTROPY = 8

function maps(pattern: Pattern, aspect: number, size: number, across = 256) {
  const pixels = render(pattern, across, Math.round(across * aspect), size)
  const make = (bytes: typeof pixels.color) => {
    const texture = new DataTexture(bytes, pixels.width, pixels.height)
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = ANISOTROPY
    return texture
  }
  return {
    map: make(pixels.color),
    normalMap: make(pixels.normal),
    gain: new Color(...pixels.gain),
  }
}
const generated = new Map<Pattern, ReturnType<typeof maps>>()

function mapsOf(pattern: Pattern, look: Look, size: number) {
  const data = generated.get(pattern) ?? maps(pattern, look.aspect ?? 1, size, look.pixels)
  generated.set(pattern, data)
  return data
}

/** Calculates textures that most flats need while the page has nothing to do, one at a time. */
export function prepare(names: string[]) {
  // Without it, they are made when they are first shown.
  if (typeof requestIdleCallback === 'undefined') return
  const [name, ...rest] = names
  if (!name) return
  requestIdleCallback(() => {
    const look = looks.get(name)
    const size = registries.materials.get(name)?.tileSize ?? 1000
    if (look?.pattern) mapsOf(look.pattern, look, size)
    prepare(rest)
  })
}

// UVs are metres. Translate the origin before applying the inverse texture rotation and size.
export function position(texture: Texture, use: MaterialUse, size: number, aspect: number) {
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.matrixAutoUpdate = false
  texture.matrix.setUvTransform(
    0,
    0,
    1 / toMetres(size),
    1 / toMetres(size * aspect),
    toRadians(use.rotation ?? 0),
    0,
    0,
  )
  texture.matrix.multiply(
    new Matrix3().makeTranslation(-toMetres(use.offset?.x ?? 0), -toMetres(use.offset?.y ?? 0)),
  )
  texture.needsUpdate = true
  return texture
}

function remember<T extends Material>(store: Map<string, T>, key: string, value: T, limit: number) {
  if (store.size >= limit) {
    const oldest = store.entries().next().value
    if (oldest) {
      store.delete(oldest[0])
      oldest[1].dispose()
      if (Object.is(store, cache) && oldest[1] instanceof MeshStandardMaterial) {
        oldest[1].map?.dispose()
        oldest[1].normalMap?.dispose()
      }
    }
  }
  store.set(key, value)
  return value
}
const photos = new Map<string, ReturnType<typeof photo>>()
function load(id: string) {
  let pending = photos.get(id)
  if (!pending) {
    pending = photo(id)
    if (photos.size >= 12) photos.delete(photos.keys().next().value as string)
    photos.set(id, pending)
  }
  return pending
}
export const forSurface: MaterialsService['forSurface'] = (use) => {
  const own = projectStore.getState().project.customMaterials.find((m) => m.id === use.materialId)
  const source = own ?? registries.materials.get(use.materialId) ?? registries.materials.get(PAINT)
  const look = own ? undefined : looks.get(use.materialId)
  const size = use.tileSize ?? source?.tileSize ?? 1000
  const color = use.tint ?? source?.color ?? '#ffffff'
  const roughness = 1 - (use.glossiness ?? source?.glossiness ?? 0.1)
  const key = JSON.stringify([
    use.materialId,
    own?.assetId,
    color,
    roughness,
    size,
    use.rotation,
    use.offset,
  ])
  const found = cache.get(key)
  if (found) return found
  const material = new MeshStandardMaterial({
    color,
    roughness,
    metalness: look?.metalness ?? 0,
    opacity: look?.opacity ?? 1,
    transparent: !!look?.opacity,
    depthWrite: !look?.opacity,
  })
  if (look?.pattern) {
    const aspect = look.aspect ?? 1
    const data = mapsOf(look.pattern, look, source?.tileSize ?? size)
    material.color.multiply(data.gain)
    material.map = position(data.map.clone(), use, size, aspect)
    material.map.colorSpace = SRGBColorSpace
    material.normalMap = position(data.normalMap.clone(), use, size, aspect)
  } else if (own?.assetId) {
    const id = own.assetId
    void load(id)
      .then((image) => {
        const texture = new Texture(image)
        texture.colorSpace = SRGBColorSpace
        material.map = position(texture, use, size, image.height / image.width)
        material.needsUpdate = true
        const dark = shaded.get(material)
        if (dark instanceof MeshStandardMaterial) {
          dark.map = material.map
          dark.needsUpdate = true
        }
        invalidate()
      })
      .catch(() => {
        photos.delete(id)
        cache.delete(key)
      })
  }
  return remember(cache, key, material, 256)
}

const shaded = new WeakMap<Material, Material>()
export const withShade: MaterialsService['withShade'] = (material) => {
  const found = shaded.get(material)
  if (found) return found
  const dark = material.clone()
  dark.vertexColors = true
  // It uses the same textures, so it goes when they go.
  material.addEventListener('dispose', () => {
    dark.dispose()
    shaded.delete(material)
  })
  shaded.set(material, dark)
  return dark
}

export const forPart: MaterialsService['forPart'] = (finish, original) => {
  if (finish?.kind === 'replace') return forSurface(finish.use)
  const base = original ?? forSurface({ materialId: PAINT })
  if (!finish) return base
  const variants = tinted.get(base) ?? new Map<string, Material>()
  tinted.set(base, variants)
  const found = variants.get(finish.color)
  if (found) return found
  const copy = base.clone()
  if ('color' in copy && copy.color instanceof Color) copy.color.multiply(new Color(finish.color))
  return remember(variants, finish.color, copy, 64)
}
