/**
 * The textures of our own patterns. A soft version is there at once, and a sharp one takes its place
 * when another thread has calculated it. The texture objects stay the same, so materials and their
 * copies need no change.
 */
import { invalidate } from '@react-three/fiber'
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RGFormat,
} from 'three'
import type { Look } from './library'
import { type Pattern, render } from './patterns'
import type { Answer, Request } from './worker'

/** Keeps floors sharp where they are seen at a low angle. Graphics cards use less if they must. */
const ANISOTROPY = 8
/** Pixels across the version that is calculated at once. */
const SOFT = 256

type Kind = 'color' | 'normal' | 'rough'
type Maps = {
  sources: Partial<Record<Kind, DataTexture>>
  gain: Color
  /** Uses of the soft version. Empty once the sharp one is there. */
  waiting: DataTexture[]
}
const generated = new Map<Pattern, Maps>()
const requested = new Map<string, Maps>()

let worker: Worker | undefined
function ask(request: Request) {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('pixels' in data) sharpen(data)
    }
  }
  worker.postMessage(request)
}

function sharpen({ name, pixels }: Extract<Answer, { pixels: unknown }>) {
  const maps = requested.get(name)
  if (!maps) return
  requested.delete(name)
  const { width, height } = pixels
  for (const kind of Object.keys(maps.sources) as Kind[]) {
    const source = maps.sources[kind]
    const data = pixels[kind]
    if (source && data) source.source.data = { data, width, height }
  }
  for (const texture of maps.waiting) {
    // The graphics card can't change the size of a texture, so it gets a new one.
    texture.dispose()
    texture.needsUpdate = true
  }
  maps.waiting = []
  invalidate()
}

/** `name` is the key in `looks`, `size` the real width of one repeat. */
export function mapsOf(name: string, pattern: Pattern, look: Look, size: number) {
  const found = generated.get(pattern)
  if (found) return found
  const aspect = look.aspect ?? 1
  const across = look.pixels ?? SOFT
  const sharper = across > SOFT && typeof Worker !== 'undefined'
  const first = sharper ? SOFT : across
  const pixels = render(pattern, first, Math.round(first * aspect), size)
  const maps: Maps = { sources: {}, gain: new Color(...pixels.gain), waiting: [] }
  for (const kind of ['color', 'normal', 'rough'] as const) {
    const bytes = pixels[kind]
    if (!bytes) continue
    const format = kind === 'rough' ? RGFormat : RGBAFormat
    const texture = new DataTexture(bytes, pixels.width, pixels.height, format)
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = ANISOTROPY
    maps.sources[kind] = texture
  }
  generated.set(pattern, maps)
  if (sharper) {
    requested.set(name, maps)
    const height = Math.round(across * aspect)
    ask({ name, width: across, height, millimetres: size, peak: pixels.peak })
  }
  return maps
}

/** The same picture that can be placed on its own. */
export function copyOf(maps: Maps, kind: Kind) {
  const copy = maps.sources[kind]?.clone()
  if (copy && [...requested.values()].includes(maps)) maps.waiting.push(copy)
  return copy
}
