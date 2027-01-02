/** Pictures in the browser: decoding, scaling down, cropping, turning and encoding. */
import { type FileType, PlanFileError } from './file-type'
import { MAX_SIDE, type Preparation, result, type Size } from './preparation'

/** `type` is how it should be stored. */
export type Picture = { canvas: HTMLCanvasElement; type: 'image/png' | 'image/jpeg' }

const JPEG_QUALITY = 0.92

/** A white canvas, so that transparent plans stay readable. */
export function whiteCanvas({ width, height }: Size) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The browser has no memory left for this picture')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

export async function decodeImage(
  bytes: Uint8Array,
  type: Exclude<FileType, 'pdf'>,
): Promise<Picture> {
  let bitmap: ImageBitmap
  try {
    // Photos are turned the way the camera was held.
    bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: `image/${type}` }), {
      imageOrientation: 'from-image',
    })
  } catch (error) {
    throw new PlanFileError('damaged', error)
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const size = { width: bitmap.width * scale, height: bitmap.height * scale }
  const { canvas, context } = whiteCanvas(size)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  // Photos would be huge as PNG, and drawings would get smudged as JPEG.
  return { canvas, type: type === 'png' ? 'image/png' : 'image/jpeg' }
}

/** The cropped and straightened picture. */
export function prepare({ canvas: source, type }: Picture, preparation: Preparation): Picture {
  const { width, height, matrix } = result(preparation)
  const { canvas, context } = whiteCanvas({ width, height })
  const { crop } = preparation
  context.setTransform(...matrix)
  context.drawImage(
    source,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
  )
  return { canvas, type }
}

export const encode = ({ canvas, type }: Picture) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be saved'))),
      type,
      JPEG_QUALITY,
    ),
  )
