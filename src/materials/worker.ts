/** Calculates sharp textures away from the page, which would stop for up to a second. */
import { looks } from './library'
import { type Pixels, render } from './patterns'

export type Request = {
  name: string
  width: number
  height: number
  millimetres: number
  peak: number
}
export type Answer = { name: string; pixels: Pixels }

self.onmessage = ({ data }: MessageEvent<Request>) => {
  const pattern = looks.get(data.name)?.pattern
  if (!pattern) return
  const pixels = render(pattern, data.width, data.height, data.millimetres, data.peak)
  const { color, normal, rough } = pixels
  const answer: Answer = { name: data.name, pixels }
  self.postMessage(answer, {
    transfer: [color, normal, rough].flatMap((bytes) => (bytes ? [bytes.buffer] : [])),
  })
}
