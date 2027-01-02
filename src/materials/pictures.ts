/** Small pictures of the materials, calculated by the worker so that opening the panel stays quick. */
import { looks } from './library'
import { load } from './three-materials'
import type { Answer, PictureRequest } from './worker'

/** Pixels across a picture. It is shown smaller, for sharp screens. */
const PICTURE = 112

/** Addresses for an `<img>`, by material or asset. */
const pictures = new Map<string, Promise<string>>()
const waiting = new Map<string, (picture: ImageData) => void>()
let worker: Worker | undefined

function addressOf(draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PICTURE
  const context = canvas.getContext('2d')
  if (context) draw(context)
  return canvas.toDataURL()
}

/** The middle of an uploaded photo. */
export function pictureOfPhoto(assetId: string): Promise<string> {
  const found = pictures.get(assetId)
  if (found) return found
  const picture = load(assetId).then((photo) => {
    const { width, height } = photo
    const side = Math.min(width, height)
    return addressOf((context) =>
      context.drawImage(
        photo,
        (width - side) / 2,
        (height - side) / 2,
        side,
        side,
        0,
        0,
        PICTURE,
        PICTURE,
      ),
    )
  })
  pictures.set(assetId, picture)
  picture.catch(() => pictures.delete(assetId))
  return picture
}

/** Nothing for materials of one colour. Each picture is calculated once. */
export function pictureOf(name: string, color: string): Promise<string> | undefined {
  if (!looks.get(name)?.pattern) return
  const found = pictures.get(name)
  if (found) return found
  if (!worker) {
    // Not the worker of the textures, which the 3D view may be waiting for.
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('picture' in data) waiting.get(data.name)?.(data.picture)
      waiting.delete(data.name)
    }
  }
  const request: PictureRequest = { name, color, picture: PICTURE }
  const picture = new Promise<ImageData>((resolve) => waiting.set(name, resolve)).then((pixels) =>
    addressOf((context) => context.putImageData(pixels, 0, 0)),
  )
  pictures.set(name, picture)
  worker.postMessage(request)
  return picture
}
