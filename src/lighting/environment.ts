/**
 * A plain studio-like surrounding. It gives every surface its smallest brightness, and metal and
 * gloss something to reflect.
 */
import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  PMREMGenerator,
  RGBAFormat,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { mix } from './sun'

const WIDTH = 64
const HEIGHT = 32
/** Light in a home has touched wood and fabric, more so from below. */
const FROM_ABOVE = [1, 0.98, 0.94]
const FROM_BELOW = [1, 0.96, 0.88]

/** Radiance by direction. Its red, the brightest part, averages 1 over the sphere, so that intensity is brightness. */
export function surroundings(): Float32Array<ArrayBuffer> {
  const data = new Float32Array(WIDTH * HEIGHT * 4)
  let sum = 0
  let weights = 0
  for (let y = 0; y < HEIGHT; y++) {
    // Rows run from straight down to straight up.
    const elevation = ((y + 0.5) / HEIGHT - 0.5) * Math.PI
    for (let x = 0; x < WIDTH; x++) {
      const turn = ((x + 0.5) / WIDTH) * 2 * Math.PI
      // Two soft bright patches at window height, one larger than the other.
      const patch = (at: number, size: number) =>
        Math.exp(-((Math.sin((turn - at) / 2) / size) ** 2) - ((elevation - 0.25) / 0.35) ** 2)
      const value =
        0.85 + 0.12 * Math.sin(elevation) + 1.3 * patch(0.7, 0.22) + 0.7 * patch(3.9, 0.18)
      const i = (y * WIDTH + x) * 4
      const above = 0.5 + 0.5 * Math.sin(elevation)
      for (let c = 0; c < 3; c++) {
        data[i + c] = value * mix(FROM_BELOW[c] as number, FROM_ABOVE[c] as number, above)
      }
      data[i + 3] = 1
      sum += value * Math.cos(elevation)
      weights += Math.cos(elevation)
    }
  }
  for (let i = 0; i < data.length; i++) {
    if (i % 4 !== 3) data[i] = ((data[i] as number) * weights) / sum
  }
  return data
}

export function createEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const half = Uint16Array.from(surroundings(), (value) => DataUtils.toHalfFloat(value))
  const source = new DataTexture(half, WIDTH, HEIGHT, RGBAFormat, HalfFloatType)
  source.mapping = EquirectangularReflectionMapping
  source.minFilter = source.magFilter = LinearFilter
  source.needsUpdate = true
  const generator = new PMREMGenerator(renderer)
  const result = generator.fromEquirectangular(source)
  generator.dispose()
  source.dispose()
  return result
}
