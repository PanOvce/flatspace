import {
  Box3,
  CompressedTexture,
  Group,
  LoadingManager,
  Mesh,
  type Object3D,
  RGBAFormat,
  Texture,
  UnsignedByteType,
  Vector3,
} from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { type ModelInfo, toMetres, toMillimetres, toRadians } from '@/contracts'
import { joinMeshes } from './merge'
import { t } from './translate'

export type Draft = Omit<ModelInfo, 'assetId'>
const limit = 2048
const draco = new DRACOLoader()
const basis = new KTX2Loader()
// Decode Basis to RGBA so resizing also works without GPU compression support.
basis.workerConfig = {
  astcSupported: false,
  astcHDRSupported: false,
  etc1Supported: false,
  etc2Supported: false,
  dxtSupported: false,
  bptcSupported: false,
  pvrtcSupported: false,
}

function invalid(): never {
  throw new Error(t('invalid'))
}

export function header(data: ArrayBuffer) {
  const view = new DataView(data)
  const word = (i: number) => view.getUint32(i, true)
  if (
    data.byteLength < 20 ||
    word(0) !== 0x46546c67 ||
    word(4) !== 2 ||
    word(8) !== data.byteLength ||
    word(16) !== 0x4e4f534a
  )
    invalid()
  const end = 20 + word(12)
  if (end > data.byteLength || end % 4) invalid()
  const json = JSON.parse(new TextDecoder().decode(data.slice(20, end)))
  if (json.asset?.version !== '2.0') invalid()
  for (const entry of [...(json.buffers ?? []), ...(json.images ?? [])]) {
    if (
      entry.uri !== undefined &&
      (typeof entry.uri !== 'string' ||
        !/^data:(image\/(png|jpeg|webp|avif|ktx2)|application\/(octet-stream|gltf-buffer));base64,/i.test(
          entry.uri,
        ))
    )
      throw new Error(t('external'))
  }
  return { json, end }
}

// Carry the transform with the content-addressed asset, even outside this library.
export function encode(data: ArrayBuffer, info: Draft, resized: Map<number, string>) {
  const { json, end } = header(data)
  // Keep compressed geometry and buffer offsets intact. Point only affected
  // textures at their resized PNG, including those using a format extension.
  for (const [index, uri] of resized) {
    const texture = json.textures[index]
    texture.source = json.images.push({ uri, mimeType: 'image/png' }) - 1
    for (const extension of ['KHR_texture_basisu', 'EXT_texture_webp', 'EXT_texture_avif']) {
      if (texture.extensions) delete texture.extensions[extension]
    }
  }
  json.asset.extras = {
    ...json.asset.extras,
    flatspace: { size: info.size, frontRotation: info.frontRotation },
  }
  const bytes = new TextEncoder().encode(JSON.stringify(json))
  const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(32)
  padded.set(bytes)
  const prefix = data.slice(0, 20)
  const view = new DataView(prefix)
  view.setUint32(8, 20 + padded.length + data.byteLength - end, true)
  view.setUint32(12, padded.length, true)
  return new Blob([prefix, padded, data.slice(end)], { type: 'model/gltf-binary' })
}

function shrink(texture: Texture) {
  const { width, height } = texture.image as HTMLCanvasElement
  const factor = limit / Math.max(width, height)
  if (factor >= 1) return
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * factor))
  canvas.height = Math.max(1, Math.round(height * factor))
  const context = canvas.getContext('2d') ?? invalid()
  if (texture instanceof CompressedTexture) {
    const mip = texture.mipmaps?.[0]
    if (!mip || Number(texture.format) !== RGBAFormat || texture.type !== UnsignedByteType)
      invalid()
    const raw = document.createElement('canvas')
    raw.width = width
    raw.height = height
    raw
      .getContext('2d')
      ?.putImageData(new ImageData(new Uint8ClampedArray(mip.data), width, height), 0, 0)
    context.drawImage(raw, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    texture.mipmaps = [
      { width: canvas.width, height: canvas.height, data: new Uint8Array(pixels.data.buffer) },
    ]
    texture.image = { width: canvas.width, height: canvas.height }
    texture.generateMipmaps = true
  } else {
    context.drawImage(texture.image as HTMLCanvasElement, 0, 0, canvas.width, canvas.height)
    texture.image = canvas
  }
  texture.needsUpdate = true
  return canvas
}

export function orient(scene: Object3D, turn: number, size?: Draft['size']) {
  const pivot = new Group()
  pivot.add(scene)
  pivot.rotation.y = toRadians(turn)
  const box = new Box3().setFromObject(pivot, true)
  const extent = box.getSize(new Vector3())
  if (box.isEmpty() || !extent.toArray().every(Number.isFinite) || !extent.length()) invalid()
  pivot.position.copy(box.getCenter(new Vector3())).negate()
  pivot.position.y = -box.min.y
  const root = new Group()
  root.add(pivot)
  if (size) {
    for (const axis of ['x', 'y', 'z'] as const) {
      if (!(size[axis] > 0 && Number.isFinite(size[axis]))) invalid()
      if (extent[axis]) root.scale[axis] = toMetres(size[axis]) / extent[axis]
    }
  }
  root.updateMatrixWorld()
  return { root, extent }
}

export async function decode(file: Blob, stored = false) {
  if (file.size > 256 * 1024 * 1024) throw new Error(t('large'))
  const data = await file.arrayBuffer()
  const { json } = header(data)
  const manager = new LoadingManager()
  manager.setURLModifier((url) => (/^(blob:|data:)/i.test(url) ? url : invalid()))
  let failed = false
  manager.onError = () => {
    failed = true
  }
  const loader = new GLTFLoader(manager)
    .setDRACOLoader(draco)
    .setKTX2Loader(basis)
    .setMeshoptDecoder(MeshoptDecoder)
  const { scene, parser } = await loader.parseAsync(data, '')
  if (failed) invalid()
  const names = new Set<string>()
  const textures = new Set<Texture>()
  let triangles = 0
  const remove: Object3D[] = []
  scene.traverse((child) => {
    if ('isLight' in child || 'isCamera' in child) remove.push(child)
    if (!(child instanceof Mesh)) return
    const g = child.geometry
    if (!g.attributes.position) invalid()
    triangles +=
      Math.floor((g.index ?? g.attributes.position).count / 3) *
      ('isInstancedMesh' in child ? child.count : 1)
    for (const material of [child.material].flat()) {
      if (!material.name || material.name in Object.prototype)
        material.name = `Material ${names.size + 1}`
      names.add(material.name)
      for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value)
    }
  })
  for (const object of remove) object.removeFromParent()
  if (!triangles) invalid()
  const resized = new Map<number, string>()
  for (const texture of textures) {
    const canvas = shrink(texture)
    const index = parser.associations.get(texture)?.textures
    if (canvas && index !== undefined && !stored) resized.set(index, canvas.toDataURL())
  }
  if (stored) joinMeshes(scene)
  const correction = stored ? json.asset.extras?.flatspace : undefined
  const turn = correction?.frontRotation ?? 0
  if (!Number.isFinite(turn)) invalid()
  const { root, extent } = orient(scene, turn, correction?.size)
  const mm = (n: number) => Math.max(1, Math.round(toMillimetres(n) * 100) / 100)
  const info: Draft = {
    name: file instanceof File ? file.name.replace(/\.glb$/i, '') : 'Model',
    category: '',
    mount: 'floor',
    frontRotation: 0,
    triangles,
    parts: [...names],
    size: { x: mm(extent.x), y: mm(extent.y), z: mm(extent.z) },
  }
  return { data, root, info, resized }
}
