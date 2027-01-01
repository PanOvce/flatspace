import type { Camera, Scene, WebGLRenderer } from 'three'
import { type CameraPose, toDegrees, toRadians } from '@/contracts'
import { activeLevel, editorStore, projectStore, service } from '@/core'

/** Lives outside React, so going to the plan and back keeps the camera where it was. */
export const view: {
  pose?: CameraPose
  renderer?: WebGLRenderer
  scene?: Scene
  camera?: Camera
  /** Draws a new frame; frames are only drawn when something changed. */
  invalidate?: () => void
} = {}

/** Near a corner of the largest room, looking across it. */
export function startPose(): CameraPose {
  const level = activeLevel(projectStore.getState().project)
  const rooms = Object.values(service('geometry').roomShapes(level))
  const room = rooms.sort((a, b) => b.area - a.area)[0]
  const y = editorStore.getState().eyeHeight
  if (!room) return { position: { x: 0, y, z: 5000 }, yaw: 0, pitch: 0 }
  const { centre } = room
  const corner = room.outline.reduce((far, p) =>
    Math.hypot(p.x - centre.x, p.y - centre.y) > Math.hypot(far.x - centre.x, far.y - centre.y)
      ? p
      : far,
  )
  const x = centre.x + (corner.x - centre.x) * 0.7
  const z = centre.y + (corner.y - centre.y) * 0.7
  // A camera looks along -z at yaw 0.
  return {
    position: { x, y, z },
    yaw: toDegrees(Math.atan2(x - centre.x, z - centre.y)),
    pitch: -15,
  }
}

export function applyPose(camera: Camera, { position, yaw, pitch }: CameraPose) {
  camera.position.set(position.x / 1000, position.y / 1000, position.z / 1000)
  camera.rotation.set(toRadians(pitch), toRadians(yaw), 0, 'YXZ')
}

export async function capturePng(): Promise<Blob> {
  const { renderer, scene, camera } = view
  if (!renderer || !scene || !camera) throw new Error('The 3D view is not open')
  renderer.render(scene, camera)
  return new Promise((resolve, reject) =>
    renderer.domElement.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image')))),
  )
}
