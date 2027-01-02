/** PDF pages as pictures. Loaded only when somebody opens a PDF. */
import { type DocumentInitParameters, getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { MAX_PIXELS, PlanFileError } from './file-type'
import { type Picture, whiteCanvas } from './picture'

GlobalWorkerOptions.workerSrc = workerUrl

/** An A4 page gets about 300 dots per inch. */
const LONG_SIDE = 3500

/**
 * Fonts, character maps and decoders that some PDFs need, by file name. The build gives them
 * addresses that also work in a subfolder; each is fetched only when a PDF asks for it. The
 * licences travel with the fonts and decoders.
 */
const files: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(
      [
        '/node_modules/pdfjs-dist/cmaps/*',
        '/node_modules/pdfjs-dist/standard_fonts/*',
        '/node_modules/pdfjs-dist/wasm/LICENSE*',
        '/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm',
      ],
      { eager: true, query: '?url&no-inline', import: 'default' },
    ),
  ).map(([path, url]) => [path.split('/').at(-1), url]),
)

class BundledFiles {
  async fetch({ filename }: { filename: string }) {
    const url = files[filename]
    const response = url ? await fetch(url) : undefined
    if (!response?.ok) throw new Error(`No file ${filename} for this PDF`)
    return new Uint8Array(await response.arrayBuffer())
  }
}

export type Pdf = {
  pageCount: number
  /** `page` starts at 1. */
  render(page: number, longSide?: number): Promise<Picture>
  close(): void
}

/** Takes over `bytes`. Scripts inside a PDF never run: that would need pdf.js's sandbox file. */
export async function openPdf(bytes: Uint8Array): Promise<Pdf> {
  const task = getDocument({
    data: bytes,
    BinaryDataFactory: BundledFiles as unknown as DocumentInitParameters['BinaryDataFactory'],
    enableXfa: false,
    maxImageSize: MAX_PIXELS,
    verbosity: 0,
  })
  const close = () => void task.destroy().catch(() => {})
  try {
    const document = await task.promise
    return {
      pageCount: document.numPages,
      close,
      async render(number, longSide = LONG_SIDE) {
        if (!Number.isInteger(number) || number < 1 || number > document.numPages) {
          throw new PlanFileError('noPage')
        }
        try {
          const page = await document.getPage(number)
          const { width, height } = page.getViewport({ scale: 1 })
          const viewport = page.getViewport({ scale: longSide / Math.max(width, height) })
          const { canvas } = whiteCanvas(viewport)
          await page.render({ canvas, viewport }).promise
          page.cleanup()
          return { canvas, type: 'image/png' }
        } catch (error) {
          throw new PlanFileError('damaged', error)
        }
      },
    }
  } catch (error) {
    close()
    const encrypted = error instanceof Error && error.name === 'PasswordException'
    throw new PlanFileError(encrypted ? 'encrypted' : 'damaged', error)
  }
}
