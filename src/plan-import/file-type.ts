/** What a file really is, read from its first bytes. Its name and stated type are not trusted. */
import type { Size } from './preparation'

export type PlanFileProblem =
  | 'empty'
  | 'tooLarge'
  | 'tooManyPixels'
  | 'unsupported'
  | 'damaged'
  | 'encrypted'
  | 'noPage'

/** `problem` is also the key of the text shown to the user. */
export class PlanFileError extends Error {
  constructor(
    readonly problem: PlanFileProblem,
    cause?: unknown,
  ) {
    super(`The plan can't be used (${problem})`, { cause })
    this.name = 'PlanFileError'
  }
}

export const MAX_FILE_BYTES = 100 * 1024 * 1024
/** Checked before decoding: a tiny file can claim to be an image that fills all memory. */
export const MAX_PIXELS = 120_000_000

export type FileType = 'pdf' | 'png' | 'jpeg' | 'webp'

const text = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length))

export function fileType(bytes: Uint8Array): FileType | undefined {
  if (text(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return 'png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 4) === 'WEBP') return 'webp'
  // The PDF standard allows other bytes before the header.
  if (text(bytes, 0, 1024).includes('%PDF-')) return 'pdf'
  return undefined
}

function jpegSize(bytes: Uint8Array, view: DataView): Size | undefined {
  let at = 2
  while (at + 9 <= bytes.length) {
    if (bytes[at] !== 0xff) return undefined
    const marker = bytes[at + 1] ?? 0
    if (marker === 0xff) {
      at += 1
      continue
    }
    // Start of frame. C4, C8 and CC in the same range mean something else.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) }
    }
    at += 2 + view.getUint16(at + 2)
  }
  return undefined
}

function webpSize(bytes: Uint8Array, view: DataView): Size | undefined {
  const kind = text(bytes, 12, 4)
  if (bytes.length < 30) return undefined
  if (kind === 'VP8 ') {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff }
  }
  if (kind === 'VP8L') {
    const bits = view.getUint32(21, true)
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
  }
  if (kind === 'VP8X') {
    const side = (at: number) => (view.getUint32(at, true) & 0xffffff) + 1
    return { width: side(24), height: (view.getUint32(26, true) >>> 8) + 1 }
  }
  return undefined
}

/** Size in the file, before a photo is turned. Undefined if the header makes no sense. */
export function imageSize(bytes: Uint8Array): Size | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = fileType(bytes)
  let size: Size | undefined
  if (type === 'png' && bytes.length >= 24) {
    size = { width: view.getUint32(16), height: view.getUint32(20) }
  } else if (type === 'jpeg') size = jpegSize(bytes, view)
  else if (type === 'webp') size = webpSize(bytes, view)
  return size?.width && size.height ? size : undefined
}

/** Reads and checks a file. Throws a `PlanFileError` for anything that can't be a plan. */
export async function readPlanFile(file: Blob): Promise<{ type: FileType; bytes: Uint8Array }> {
  if (!file.size) throw new PlanFileError('empty')
  if (file.size > MAX_FILE_BYTES) throw new PlanFileError('tooLarge')
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await file.arrayBuffer())
  } catch (error) {
    throw new PlanFileError('damaged', error)
  }
  const type = fileType(bytes)
  if (!type) throw new PlanFileError('unsupported')
  if (type !== 'pdf') {
    const size = imageSize(bytes)
    if (!size) throw new PlanFileError('damaged')
    if (size.width * size.height > MAX_PIXELS) throw new PlanFileError('tooManyPixels')
  }
  return { type, bytes }
}
