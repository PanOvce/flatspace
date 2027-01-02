import { useEffect, useState } from 'react'
import { createStore } from 'zustand/vanilla'
import type { Id } from '@/contracts'
import { service } from '@/core'
import { imageSize } from './file-type'
import type { Size } from './preparation'

/** True while the picture can be moved and turned in the plan. Not part of the project. */
export const adjusting = createStore<{ on: boolean }>(() => ({ on: false }))

/** Size of the stored picture in pixels. Reads only its header. */
export function usePictureSize(assetId: Id | undefined): Size | undefined {
  const [known, setKnown] = useState<{ assetId: Id; size: Size }>()
  useEffect(() => {
    if (!assetId) return
    let closed = false
    const load = async () => {
      const file = await service('storage').getAsset(assetId)
      const size = file && imageSize(new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer()))
      if (size && !closed) setKnown({ assetId, size })
    }
    load().catch((error) => console.error('The plan picture could not be read', error))
    return () => {
      closed = true
    }
  }, [assetId])
  return known && known.assetId === assetId ? known.size : undefined
}
