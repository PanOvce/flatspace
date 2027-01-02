/** Draws a square piece of a material, near enough to see what it is. */
import { definitions } from './library'
import { type Pattern, render } from './patterns'

/** How much of one repeat is shown. Threads and joints are too fine to be seen otherwise. */
const SHOWN: Record<string, number> = { fabric: 0.25, carpet: 0.25, tile: 0.35, wallpaper: 1 }
const BOARDS = /Boards$/

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const screen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

/** RGBA with the first row at the top. `color` is the material's own, such as `#c09a6b`. */
export function crop(name: string, pattern: Pattern, aspect: number, color: string, size: number) {
  const { category = '', tileSize = 1000 } = definitions.find(({ id }) => id === name) ?? {}
  const width = Math.ceil(size / (BOARDS.test(name) ? 1 / 3 : (SHOWN[category] ?? 0.5)))
  const height = Math.max(size, Math.round(width * aspect))
  const pixels = render(pattern, width, height, tileSize)
  const own = [1, 3, 5].map((at, c) => {
    const value = Number.parseInt(color.slice(at, at + 2), 16) / 255
    return linear(value) * (pixels.gain[c] as number)
  })
  const bytes = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = ((height - 1 - y) * width + x) * 4
      const to = (y * size + x) * 4
      for (let c = 0; c < 3; c++) {
        const tone = linear((pixels.color[from + c] as number) / 255) * (own[c] as number)
        bytes[to + c] = 255 * screen(Math.min(1, tone))
      }
      bytes[to + 3] = 255
    }
  }
  return bytes
}
