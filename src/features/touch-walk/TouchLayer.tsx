/** Puts the touch controls over the 3D view, and lets two fingers zoom it. */
import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { PerspectiveCamera } from 'three'
import type { Point, Selection } from '@/contracts'
import { editorStore } from '@/core'
import { zoomed } from './directions'
import { TouchControls } from './TouchControls'

const NO_FINGER = -1
const isItem = ({ kind }: Selection) => kind === 'item'

/** Two fingers zoom like a lens. The camera stays where it is, so walls are no matter. */
function usePinch() {
  const get = useThree((state) => state.get)
  useEffect(() => {
    const { gl, camera, invalidate } = get()
    const canvas = gl.domElement
    if (!(camera instanceof PerspectiveCamera)) return
    const widest = camera.fov
    const fingers = new Map<number, Point>()
    let start: { spread: number; angle: number } | undefined

    const setAngle = (angle: number) => {
      if (camera.fov === angle) return
      camera.fov = angle
      camera.updateProjectionMatrix()
      invalidate()
    }
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const down = (event: PointerEvent) => {
      if (event.target !== canvas) return
      if (event.pointerType !== 'touch') {
        // A mouse has no way to zoom back.
        if (event.pointerType === 'mouse') setAngle(widest)
        return
      }
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (fingers.size === 1 && !editorStore.getState().selection.some(isItem)) {
        // Like in the plan, a finger moves furniture only after a tap on it. Most of the picture is
        // furniture, and looking around must not rearrange it. This ends the drag that the
        // placement feature has just begun. The camera knows its finger by its number and goes on.
        window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: NO_FINGER }))
      }
      if (fingers.size !== 2) return
      start = { spread: spread() || 1, angle: camera.fov }
      // One finger may already be turning the view or moving a piece of furniture.
      for (const pointerId of fingers.keys()) {
        const cancel = { pointerId, pointerType: 'touch', bubbles: true }
        canvas.dispatchEvent(new PointerEvent('pointercancel', cancel))
      }
    }
    const move = (event: PointerEvent) => {
      if (!fingers.has(event.pointerId)) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (start) setAngle(zoomed(start.angle, spread() / start.spread))
    }
    const up = (event: PointerEvent) => {
      // The ones above are not real: the fingers are still there.
      if (event.type === 'pointercancel' && !event.isTrusted) return
      fingers.delete(event.pointerId)
      start = undefined
    }
    const clear = () => {
      fingers.clear()
      start = undefined
    }
    // After the canvas has seen the same finger, so that what it starts can be cancelled.
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move, { capture: true })
    window.addEventListener('pointerup', up, { capture: true })
    window.addEventListener('pointercancel', up, { capture: true })
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move, { capture: true })
      window.removeEventListener('pointerup', up, { capture: true })
      window.removeEventListener('pointercancel', up, { capture: true })
      window.removeEventListener('blur', clear)
    }
  }, [get])
}

export function TouchLayer() {
  const gl = useThree((state) => state.gl)
  const { i18n } = useTranslation()
  usePinch()
  useEffect(() => {
    // Ordinary page elements can't be drawn from inside the canvas. Not next to the canvas either:
    // its own parent counts every touch inside as a click in the scene.
    const host = document.createElement('div')
    const page = gl.domElement.closest('main') ?? document.body
    page.append(host)
    const root = createRoot(host)
    root.render(
      <I18nextProvider i18n={i18n}>
        <TouchControls />
      </I18nextProvider>,
    )
    return () => {
      host.remove()
      // React refuses to remove a root while it is drawing another one.
      setTimeout(() => root.unmount())
    }
  }, [gl, i18n])
  return null
}
