/** Calculates sharp textures away from the page, which would stop for up to a second. */
import { looks } from './library'
import { type Pixels, render } from './patterns'
import { crop } from './picture'

export type Request = {
  name: string
  width: number
  height: number
  millimetres: number
  peak: number
}
export type PictureRequest = { name: string; color: string; picture: number }
export type Answer = { name: string; pixels: Pixels } | { name: string; picture: ImageData }

self.onmessage = ({ data }: MessageEvent<Request | PictureRequest>) => {
  const look = looks.get(data.name)
  if (!look?.pattern) return
  if ('picture' in data) {
    const bytes = crop(data.name, look.pattern, look.aspect ?? 1, data.color, data.picture)
    const picture = new ImageData(bytes, data.picture, data.picture)
    self.postMessage({ name: data.name, picture } satisfies Answer)
    return
  }
  const pixels = render(look.pattern, data.width, data.height, data.millimetres, data.peak)
  const { color, normal, rough } = pixels
  const answer: Answer = { name: data.name, pixels }
  self.postMessage(answer, {
    transfer: [color, normal, rough].flatMap((bytes) => (bytes ? [bytes.buffer] : [])),
  })
}
