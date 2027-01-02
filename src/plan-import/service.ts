import type { PlanImage, PlanImportService } from '@/contracts'
import { service } from '@/core'
import { readPlanFile } from './file-type'
import type { Pdf } from './pdf'
import { decodeImage, encode, type Picture } from './picture'

/** An image has its one picture at once; of a PDF the user picks a page. */
export type OpenedPlan = { picture: Picture; pdf?: undefined } | { pdf: Pdf; picture?: undefined }

export async function openPlan(file: Blob): Promise<OpenedPlan> {
  const { type, bytes } = await readPlanFile(file)
  if (type !== 'pdf') return { picture: await decodeImage(bytes, type) }
  const { openPdf } = await import('./pdf')
  return { pdf: await openPdf(bytes) }
}

export async function store(picture: Picture): Promise<PlanImage> {
  const assetId = await service('storage').putAsset(await encode(picture))
  return { assetId, width: picture.canvas.width, height: picture.canvas.height }
}

export const planImport: PlanImportService = {
  async load(file, page = 1) {
    const { picture, pdf } = await openPlan(file)
    if (picture) return store(picture)
    try {
      return await store(await pdf.render(page))
    } finally {
      pdf.close()
    }
  },
  async pageCount(file) {
    const { pdf } = await openPlan(file)
    if (!pdf) return 1
    pdf.close()
    return pdf.pageCount
  },
}
