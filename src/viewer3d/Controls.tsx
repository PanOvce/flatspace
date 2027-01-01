/** STAND-IN (package C): drag to look, WASD or arrows to move, Q and E for height when flying. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { toRadians } from '@/contracts'
import { activeLevel, editorStore, projectStore, service, useEditor } from '@/core'
import { applyPose, startPose, view } from './camera'

const SPEED = 2200 // mm per second
const BODY_RADIUS = 200
const STEP = 50
const KEYS: Record<string, [right: number, forward: number, up: number]> = {
  KeyW: [0, 1, 0],
  ArrowUp: [0, 1, 0],
  KeyS: [0, -1, 0],
  ArrowDown: [0, -1, 0],
  KeyD: [1, 0, 0],
  ArrowRight: [1, 0, 0],
  KeyA: [-1, 0, 0],
  ArrowLeft: [-1, 0, 0],
  KeyE: [0, 0, 1],
  KeyQ: [0, 0, -1],
}

export function Controls() {
  const { gl, scene, camera, invalidate } = useThree()
  const mode = useEditor((state) => state.mode)
  const held = useRef(new Set<string>())

  useEffect(() => {
    Object.assign(view, { renderer: gl, scene, camera, invalidate })
    view.pose ??= startPose()
    if (mode === 'walk') {
      const { position } = view.pose
      view.pose = {
        ...view.pose,
        position: { ...position, y: editorStore.getState().eyeHeight },
      }
    }
    applyPose(camera, view.pose)
    invalidate()
  }, [gl, scene, camera, invalidate, mode])

  useEffect(() => {
    const canvas = gl.domElement
    let last: { x: number; y: number } | null = null
    const down = (event: PointerEvent) => {
      last = { x: event.clientX, y: event.clientY }
    }
    const move = (event: PointerEvent) => {
      if (!last || !view.pose) return
      const pitch = view.pose.pitch - (event.clientY - last.y) * 0.17
      view.pose = {
        ...view.pose,
        yaw: view.pose.yaw - (event.clientX - last.x) * 0.17,
        pitch: Math.min(89, Math.max(-89, pitch)),
      }
      last = { x: event.clientX, y: event.clientY }
      invalidate()
    }
    const up = () => {
      last = null
    }
    const key = (event: KeyboardEvent) => {
      const typing = event.target instanceof Element && event.target.closest('input, textarea')
      if (!KEYS[event.code] || event.ctrlKey || event.metaKey || typing) return
      event.preventDefault()
      held.current.add(event.code)
      invalidate()
    }
    const release = (event: KeyboardEvent) => void held.current.delete(event.code)
    const releaseAll = () => held.current.clear()
    canvas.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', releaseAll)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', releaseAll)
    }
  }, [gl, invalidate])

  useFrame((_, delta) => {
    if (!view.pose) return
    if (held.current.size) {
      // After a pause, the first frame would otherwise jump.
      move(held.current, Math.min(delta, 0.05) * SPEED, mode === 'fly')
      invalidate()
    }
    applyPose(camera, view.pose)
  })
  return null
}

function move(held: Set<string>, distance: number, flying: boolean) {
  if (!view.pose) return
  let [right, forward, up] = [0, 0, 0]
  for (const code of held) {
    const [r, f, u] = KEYS[code] ?? [0, 0, 0]
    right += r
    forward += f
    up += u
  }
  const length = Math.hypot(right, forward, up)
  if (!length) return
  const scale = distance / length
  const { position } = view.pose
  const yaw = toRadians(view.pose.yaw)
  const pitch = flying ? toRadians(view.pose.pitch) : 0
  const ahead = forward * Math.cos(pitch)
  const dx = (right * Math.cos(yaw) - ahead * Math.sin(yaw)) * scale
  const dz = (-right * Math.sin(yaw) - ahead * Math.cos(yaw)) * scale
  if (flying) {
    const y = position.y + (up + forward * Math.sin(pitch)) * scale
    view.pose.position = { x: position.x + dx, y: Math.max(100, y), z: position.z + dz }
    return
  }
  const level = activeLevel(projectStore.getState().project)
  const { openDoors } = editorStore.getState()
  const steps = Math.ceil(distance / STEP)
  let point = { x: position.x, y: position.z }
  for (let i = 0; i < steps; i++) {
    const next = { x: point.x + dx / steps, y: point.y + dz / steps }
    point = service('geometry').walk(level, point, next, { radius: BODY_RADIUS, openDoors })
  }
  view.pose.position = { x: point.x, y: position.y, z: point.y }
}
