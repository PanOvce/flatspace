import type { Quality } from '@/contracts'

export type QualitySettings = {
  /** Largest number of pixels the scene is drawn with; a larger canvas is scaled up. */
  pixels: number
  /** Samples per pixel for smooth edges while the camera moves. */
  msaa: number
  aoSamples: number
  shadowMap: number
  /** Lamps that cast shadows. The others are part of the calculated light. */
  shadowLamps: number
  lampShadowMap: number
  /** Pictures that are averaged once the camera rests. */
  passes: number
}

export const QUALITY: Record<Quality, QualitySettings> = {
  standard: {
    // A full 2560 x 1440 screen. Scaled up, the picture is visibly soft while the camera moves.
    pixels: 3_700_000,
    msaa: 4,
    aoSamples: 12,
    shadowMap: 2048,
    shadowLamps: 3,
    lampShadowMap: 512,
    passes: 32,
  },
  low: {
    pixels: 700_000,
    msaa: 0,
    aoSamples: 6,
    shadowMap: 1024,
    shadowLamps: 1,
    lampShadowMap: 256,
    passes: 8,
  },
}

/** While moving on a computer that can't keep up, whatever the quality. */
export const HURRY: QualitySettings = {
  ...QUALITY.low,
  pixels: 160_000,
  aoSamples: 4,
}

/** Whether the processor draws the picture, because there is no usable graphics card. */
export function isSoftwareRenderer(
  gl: Pick<WebGLRenderingContext, 'getExtension' | 'getParameter'>,
): boolean {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : 0x1f01))
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
}

/** Size of the drawn picture for a canvas. */
export function pictureSize(width: number, height: number, pixels: number): [number, number] {
  const scale = Math.min(1, Math.sqrt(pixels / Math.max(1, width * height)))
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
}
