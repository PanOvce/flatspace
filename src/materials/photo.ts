import type { CustomMaterial } from '@/contracts'
import { newId, service } from '@/core'

export async function upload(file: File): Promise<CustomMaterial> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw Error('Unsupported image')
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 2048 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw Error('Canvas unavailable')
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (data) => (data ? resolve(data) : reject(Error('Encoding failed'))),
        'image/jpeg',
        0.92,
      ),
    )
    const assetId = await service('storage').putAsset(blob)
    return {
      id: newId(),
      assetId,
      name: file.name,
      color: '#ffffff',
      tileSize: 1000,
      glossiness: 0.2,
    }
  } finally {
    image.close()
  }
}

export async function photo(id: string) {
  const blob = await service('storage').getAsset(id)
  if (!blob) throw Error('Missing photo')
  const image = new Image()
  image.src = URL.createObjectURL(blob)
  try {
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(image.src)
  }
}
