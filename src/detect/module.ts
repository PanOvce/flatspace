import { type DetectService, defineModule, type SuggestedWall } from '@/contracts'

export const detectWalls: DetectService['detectWalls'] = async (image, signal) => {
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  let abort: (() => void) | undefined
  try {
    return await new Promise<SuggestedWall[]>((resolve, reject) => {
      abort = () => reject(signal?.reason)
      signal?.addEventListener('abort', abort, { once: true })
      worker.onmessage = (event) => resolve(event.data)
      worker.onerror = (event) => reject(new Error(event.message || 'Wall detection failed'))
      worker.onmessageerror = () => reject(new Error('Invalid wall detection result'))
      // Structured clone keeps the caller's pixels available for review and retries.
      worker.postMessage(image)
    })
  } finally {
    if (abort) signal?.removeEventListener('abort', abort)
    worker.terminate()
  }
}

export default defineModule({
  name: 'detect',
  setup: ({ provide }) => provide('detect', { detectWalls }),
})
