/** Connects mouse, touch and keyboard to the camera. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { Point } from '@/contracts'
import { activeLevel, editorStore, projectStore, service, useEditor } from '@/core'
import { applyPose, preparePose, setPose, view } from './camera'
import { advancePose, isMotionKey, look, pushOf } from './motion'
import { BODY_RADIUS, obstacles } from './spots'
import { viewSettings } from './view-settings'

/** Longest time a single frame may move, so that a hiccup is not a leap. */
export const MAX_FRAME = 0.25
const FIRST_FRAME = 1 / 60
/** Browsers sometimes report a huge jump while the pointer is locked. */
const MAX_JUMP = 300

/** Keys that belong to the control that has the focus. */
function usesKey(target: EventTarget | null, code: string) {
  if (!(target instanceof Element)) return false
  if (target.closest('input[type=range]')) return code.startsWith('Arrow')
  return !!target.closest('input, textarea, select, [contenteditable], [role=menu], [role=dialog]')
}

function walk(from: Point, to: Point) {
  const { openDoors, eyeHeight } = editorStore.getState()
  const level = activeLevel(projectStore.getState().project)
  return service('geometry').walk(level, from, to, {
    radius: BODY_RADIUS,
    openDoors,
    obstacles: obstacles(level, eyeHeight),
  })
}

export function Controls() {
  const get = useThree((state) => state.get)
  const gl = useThree((state) => state.gl)
  const setEvents = useThree((state) => state.setEvents)
  const mode = useEditor((state) => state.mode)
  const eyeHeight = useEditor((state) => state.eyeHeight)
  const held = useRef(new Set<string>())
  const moving = useRef(false)

  useEffect(() => {
    const { scene, camera, invalidate, advance } = get()
    view.canvas = {
      renderer: gl,
      scene,
      camera,
      invalidate: () => invalidate(),
      draw: () => advance(performance.now()),
    }
    return () => {
      view.canvas = undefined
    }
  }, [gl, get])

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new eye height moves the camera
  useEffect(() => preparePose(mode), [mode, eyeHeight])

  useEffect(() => {
    const canvas = gl.domElement
    const locked = () => document.pointerLockElement === canvas
    let last: { x: number; y: number; id: number } | null = null
    const turn = (dx: number, dy: number) => view.pose && setPose(look(view.pose, dx, dy))

    const { compute } = get().events
    setEvents({
      // With the pointer locked, clicks go to the middle of the picture.
      compute(event, state, previous) {
        if (!locked()) return compute?.(event, state, previous)
        state.pointer.set(0, 0)
        state.raycaster.setFromCamera(state.pointer, state.camera)
      },
    })
    const down = (event: PointerEvent) => {
      // A slider or menu that was used before must not keep the keys.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      last ??= { x: event.clientX, y: event.clientY, id: event.pointerId }
    }
    const move = (event: PointerEvent) => {
      if (locked()) {
        const { movementX: dx, movementY: dy } = event
        if (Math.abs(dx) < MAX_JUMP && Math.abs(dy) < MAX_JUMP) turn(dx, dy)
      } else if (last?.id === event.pointerId) {
        turn(event.clientX - last.x, event.clientY - last.y)
        last = { x: event.clientX, y: event.clientY, id: event.pointerId }
      }
    }
    const up = (event: PointerEvent) => {
      if (last?.id === event.pointerId) last = null
    }
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || usesKey(event.target, event.code)) {
        return
      }
      if (event.code === 'KeyF' && !event.repeat) {
        if (locked()) document.exitPointerLock()
        // Refused shortly after Escape, or where there is no mouse.
        else Promise.resolve(canvas.requestPointerLock()).catch(() => undefined)
      } else if (isMotionKey(event.code)) {
        event.preventDefault()
        held.current.add(event.code)
        get().invalidate()
      }
    }
    const release = (event: KeyboardEvent) => void held.current.delete(event.code)
    const releaseAll = () => {
      held.current.clear()
      last = null
    }
    const lockChanged = () => {
      last = null
      viewSettings.setState({ mouseLook: locked() })
    }
    canvas.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', releaseAll)
    document.addEventListener('pointerlockchange', lockChanged)
    return () => {
      if (locked()) document.exitPointerLock()
      releaseAll()
      viewSettings.setState({ mouseLook: false })
      setEvents({ compute })
      canvas.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', releaseAll)
      document.removeEventListener('pointerlockchange', lockChanged)
    }
  }, [gl, get, setEvents])

  useFrame(({ camera }, delta) => {
    if (!view.pose) return
    const active = held.current.size > 0
    if (active) {
      // The time since the last frame means nothing after a pause.
      const seconds = moving.current ? Math.min(delta, MAX_FRAME) : FIRST_FRAME
      const { speed } = viewSettings.getState()
      const flying = mode === 'fly'
      setPose(advancePose(view.pose, pushOf(held.current), seconds, speed, { flying, walk }))
    }
    moving.current = active
    applyPose(camera, view.pose)
  })
  return null
}
