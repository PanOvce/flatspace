/** Tells other modules which part of the plan is on the screen. */
import { editorStore } from '@/core'
import { viewport } from './plan-view'

viewport.subscribe(({ origin, mmPerPixel, size }) => {
  if (!origin || !size) return
  editorStore.setState({
    planArea: {
      from: origin,
      to: { x: origin.x + size.width * mmPerPixel, y: origin.y + size.height * mmPerPixel },
    },
  })
})
