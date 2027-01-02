/**
 * `.flatspace` files: a zip with `manifest.json`, `project.json` and `assets/<hash>`.
 * A file can come from anyone, so nothing in it is trusted before it was checked.
 */
import { strFromU8, strToU8, type Unzipped, unzip, type Zippable, zip } from 'fflate'
import { z } from 'zod'
import { FORMAT_VERSION, type Id, type Project } from '@/contracts'
import { ProjectFormatError, parseProject } from '@/core'
import { contentHash, findAssetIds } from './assets'
import { ProjectFileError } from './errors'

export const FILE_VERSION = 1
const MANIFEST = 'manifest.json'
const PROJECT = 'project.json'
const ASSET = /^assets\/([0-9a-f]{64})$/
/** Other types are dropped, so that a file can't bring in a web page, for example. */
const ASSET_TYPE = /^(image|model)\/[\w.+-]+$/

/** In bytes, unpacked. The file itself may not be larger than `total` either. */
export const LIMITS = { total: 1024 ** 3, document: 64 * 1024 ** 2, entries: 5000 }

const manifestSchema = z.object({
  app: z.literal('flatspace'),
  fileVersion: z.number().int().min(1),
  /** Hash of `project.json`, because a zip reader doesn't notice every damage. */
  projectHash: z.string(),
  /** Media types by asset id. */
  assets: z.record(z.string(), z.string()),
})

export async function packProject(
  project: Project,
  getAsset: (id: Id) => Promise<Blob | undefined>,
): Promise<Blob> {
  const document = strToU8(JSON.stringify(project))
  const types: Record<Id, string> = {}
  const files: Zippable = {}
  let total = document.length
  for (const id of findAssetIds(project)) {
    const file = await getAsset(id)
    if (!file) continue
    types[id] = file.type
    total += file.size
    if (total > LIMITS.total) throw new ProjectFileError('too-large', `${total} bytes`)
    // Pictures are compressed already.
    const level = file.type.startsWith('image/') ? 0 : 6
    files[`assets/${id}`] = [new Uint8Array(await file.arrayBuffer()), { level }]
  }
  const manifest: z.infer<typeof manifestSchema> = {
    app: 'flatspace',
    fileVersion: FILE_VERSION,
    projectHash: await contentHash(new Blob([document])),
    assets: types,
  }
  files[PROJECT] = document
  files[MANIFEST] = strToU8(JSON.stringify(manifest))
  const packed = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) =>
    zip(files, (error, data) => (error ? reject(error) : resolve(data as Uint8Array<ArrayBuffer>))),
  )
  return new Blob([packed], { type: 'application/zip' })
}

const isZip = (data: Uint8Array) => data[0] === 0x50 && data[1] === 0x4b

/** Unpacks only the entries we know by name. Sizes are checked before anything is unpacked. */
async function unpack(data: Uint8Array, limits: typeof LIMITS): Promise<Unzipped> {
  let total = 0
  let entries = 0
  let tooLarge = false
  const files = await new Promise<Unzipped>((resolve, reject) =>
    unzip(
      data,
      {
        filter({ name, originalSize }) {
          const isDocument = name === MANIFEST || name === PROJECT
          if (tooLarge || (!isDocument && !ASSET.test(name))) return false
          total += originalSize
          entries += 1
          // Written so that a size that isn't a number is refused too.
          const fits =
            total <= limits.total &&
            entries <= limits.entries &&
            (!isDocument || originalSize <= limits.document)
          if (!fits) tooLarge = true
          return fits
        },
      },
      (error, result) => (error ? reject(error) : resolve(result)),
    ),
  ).catch((error) => {
    if (tooLarge) return {}
    throw new ProjectFileError('damaged', String(error))
  })
  if (tooLarge) throw new ProjectFileError('too-large', 'unpacked')
  return files
}

function readJson(data: Uint8Array): unknown {
  try {
    return JSON.parse(strFromU8(data), (key, value) => {
      if (key === '__proto__') throw new Error('Forbidden key')
      return value
    })
  } catch (error) {
    throw new ProjectFileError('damaged', String(error))
  }
}

export async function unpackProject(
  file: Blob,
  limits = LIMITS,
): Promise<{ project: Project; assets: Map<Id, Blob> }> {
  if (file.size > limits.total) throw new ProjectFileError('too-large', `${file.size} bytes`)
  const data = new Uint8Array(await file.arrayBuffer())
  if (!isZip(data)) throw new ProjectFileError('foreign', 'not a zip')
  const files = await unpack(data, limits)
  if (!files[MANIFEST]) throw new ProjectFileError('foreign', 'no manifest')

  const about = readJson(files[MANIFEST])
  const { app, fileVersion } = (about ?? {}) as Record<string, unknown>
  if (app !== 'flatspace') throw new ProjectFileError('foreign', 'another app')
  if (Number(fileVersion) > FILE_VERSION) {
    throw new ProjectFileError('newer-version', `file version ${fileVersion}`)
  }
  const manifest = manifestSchema.safeParse(about)
  const document = files[PROJECT]
  if (!manifest.success || !document) throw new ProjectFileError('damaged', 'incomplete')
  if ((await contentHash(new Blob([document as BlobPart]))) !== manifest.data.projectHash) {
    throw new ProjectFileError('damaged', 'project.json was changed')
  }

  let project: Project
  try {
    project = parseProject(readJson(document))
  } catch (error) {
    if (!(error instanceof ProjectFormatError)) throw error
    throw new ProjectFileError(error.reason, `${error.message}, this app reads ${FORMAT_VERSION}`)
  }

  const assets = new Map<Id, Blob>()
  const needed = findAssetIds(project)
  for (const [name, content] of Object.entries(files)) {
    const id = name.match(ASSET)?.[1]
    if (!id || !needed.has(id)) continue
    const type = manifest.data.assets[id] ?? ''
    const asset = new Blob([content as BlobPart], { type: ASSET_TYPE.test(type) ? type : '' })
    if ((await contentHash(asset)) !== id) throw new ProjectFileError('damaged', name)
    assets.set(id, asset)
  }
  for (const id of Object.keys(manifest.data.assets)) {
    if (needed.has(id) && !assets.has(id)) throw new ProjectFileError('damaged', `no asset ${id}`)
  }
  return { project, assets }
}
