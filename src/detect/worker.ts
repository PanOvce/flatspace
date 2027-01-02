import { findWalls } from './findWalls'

self.onmessage = (event: MessageEvent<ImageData>) => {
  self.postMessage(findWalls(event.data))
}
