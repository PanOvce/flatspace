/** The colours that things have before anybody changes them. */
import {
  type BufferGeometry,
  Color,
  type Material,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from 'three'

const SIDE = 64
/** Points of a mesh that are looked at. More don't change the average. */
const POINTS = 2000
const hex = (color: Color) => `#${color.getHexString()}`

/** What is seen where `tint` lies over `original`. */
export const mixed = (original: string, tint: string) =>
  hex(new Color(original).multiply(new Color(tint)))

/** The tint that makes `original` look like `wanted`, or as near as it gets: it can only darken. */
export function tintFor(original: string, wanted: string) {
  const [from, to] = [new Color(original), new Color(wanted)]
  const part = (a: number, b: number) => (a ? Math.min(1, b / a) : 1)
  return hex(to.setRGB(part(from.r, to.r), part(from.g, to.g), part(from.b, to.b)))
}

function pixelsOf(image: CanvasImageSource) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context?.drawImage(image, 0, 0, SIDE, SIDE)
  return context?.getImageData(0, 0, SIDE, SIDE).data
}

/** The average colour of each named material, only where its picture is really used. */
export function coloursOf(root: Object3D): Record<string, string> {
  const sums = new Map<string, { sum: Color; count: number }>()
  const images = new Map<unknown, Uint8ClampedArray | undefined>()
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const geometry: BufferGeometry = node.geometry
    const materials: Material[] = [node.material].flat()
    materials.forEach((material, slot) => {
      const { name, color, map } = material as MeshStandardMaterial
      if (!name || !color) return
      const entry = sums.get(name) ?? { sum: new Color(0, 0, 0), count: 0 }
      sums.set(name, entry)
      const image = map?.image as CanvasImageSource | undefined
      if (image && !images.has(image)) images.set(image, pixelsOf(image))
      const pixels = images.get(image)
      const uv = geometry.getAttribute(map?.channel ? `uv${map.channel}` : 'uv')
      if (!map || !pixels || !uv) {
        entry.sum.add(color)
        entry.count++
        return
      }
      const group = geometry.groups.find(({ materialIndex }) => materialIndex === slot)
      const index = geometry.getIndex()
      const start = group?.start ?? 0
      const end = Math.min(index?.count ?? uv.count, start + (group?.count ?? Infinity))
      const wrap = (v: number) => Math.min(SIDE - 1, Math.floor((v - Math.floor(v)) * SIDE))
      for (let i = start; i < end; i += Math.max(1, Math.ceil((end - start) / POINTS))) {
        const at = index ? index.getX(i) : i
        const y = wrap(map.flipY ? 1 - uv.getY(at) : uv.getY(at))
        const pixel = (y * SIDE + wrap(uv.getX(at))) * 4
        const [r = 0, g = 0, b = 0] = pixels.subarray(pixel, pixel + 3)
        entry.sum.add(new Color().setRGB(r / 255, g / 255, b / 255, 'srgb').multiply(color))
        entry.count++
      }
    })
  })
  return Object.fromEntries(
    [...sums].flatMap(([name, { sum, count }]) =>
      count ? [[name, hex(sum.multiplyScalar(1 / count))]] : [],
    ),
  )
}
