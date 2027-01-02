import type { Camera, Object3D, Scene, WebGLRenderer } from 'three'
import { type CameraPose, type Id, type Mode, toRadians, vecToWorld } from '@/contracts'
import { activeLevel, editorStore, projectStore, service } from '@/core'
import { nearestRoom } from './flat'
import { standingPlace, viewOfRoom } from './spots'

type Canvas = {
  renderer: WebGLRenderer
  scene: Scene
  camera: Camera
  /** Draws a new frame; frames are only drawn when something changed. */
  invalidate(): void
  /** Draws a frame right now, in the same way as on the screen. */
  draw(): void
}

/** Lives outside React, so going to the plan and back keeps the camera where it was. */
export const view: {
  pose?: CameraPose
  canvas?: Canvas
  /** Left out of captured pictures. */
  highlight?: Object3D | null
} = {}

/** The project the pose belongs to, and whether there was a room to stand in. */
let placed: { projectId: Id; inRoom: boolean } | undefined
let lastMode: Mode | undefined
const listeners = new Set<() => void>()

export function setPose(pose: CameraPose) {
  view.pose = pose
  view.canvas?.invalidate()
  for (const listener of listeners) listener()
}

export function setCameraPose(pose: CameraPose) {
  placed = { projectId: projectStore.getState().project.id, inRoom: true }
  setPose(pose)
}

export function onPose(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function goToRoom(roomId: Id) {
  const level = activeLevel(projectStore.getState().project)
  const pose = viewOfRoom(level, roomId, editorStore.getState().eyeHeight)
  if (pose) setCameraPose(pose)
}

/** In the largest room, looking across it. */
function startPose(): CameraPose {
  const { project } = projectStore.getState()
  const level = activeLevel(project)
  const y = editorStore.getState().eyeHeight
  const [room] = Object.values(service('geometry').roomShapes(level)).sort(
    (a, b) => b.area - a.area,
  )
  const pose = room && viewOfRoom(level, room.roomId, y)
  placed = { projectId: project.id, inRoom: !!pose }
  if (pose) return pose
  // No rooms yet: look at whatever is there from the near side.
  const nodes = Object.values(level.nodes)
  const middle = nodes.reduce((sum, p) => sum + p.x / nodes.length, 0)
  const near = nodes.length ? Math.max(...nodes.map((p) => p.y)) : 0
  return { position: { x: middle, y, z: near + 5000 }, yaw: 0, pitch: 0 }
}

/** Called when the 3D view opens or changes its mode. */
export function preparePose(mode: Mode) {
  const { project } = projectStore.getState()
  let pose = view.pose
  if (!pose || !placed?.inRoom || placed.projectId !== project.id) pose = startPose()
  if (mode === 'walk') {
    const { eyeHeight } = editorStore.getState()
    let { x, z } = pose.position
    const level = activeLevel(project)
    const room = lastMode === 'fly' && nearestRoom(level, { x, y: z })
    if (room) {
      // Flying can end anywhere, also in a wall or outside.
      const point = standingPlace(level, room, { x, y: z }, eyeHeight)
      x = point.x
      z = point.y
    }
    const pitch = Math.abs(pose.pitch) > 60 ? -12 : pose.pitch
    pose = { ...pose, pitch, position: { x, y: eyeHeight, z } }
  }
  lastMode = mode
  setPose(pose)
}

export function applyPose(camera: Camera, { position, yaw, pitch }: CameraPose) {
  camera.position.set(...vecToWorld(position))
  camera.rotation.set(toRadians(pitch), toRadians(yaw), 0, 'YXZ')
}

/** What is on the screen now, effects included, but without the lines round the selection. */
export async function capturePng(): Promise<Blob> {
  const { canvas, highlight } = view
  if (!canvas) throw new Error('The 3D view is not open')
  if (highlight) highlight.visible = false
  // Tells the lighting not to draw in the simple way it uses for movement on slow computers.
  canvas.scene.userData.exact = true
  try {
    canvas.draw()
    // The light of a change that was just made can follow one picture later.
    canvas.draw()
  } finally {
    canvas.scene.userData.exact = false
  }
  // `toBlob` copies the picture before it returns, so the next frame can follow at once.
  const picture = new Promise<Blob>((resolve, reject) =>
    canvas.renderer.domElement.toBlob((blob) =>
      blob ? resolve(blob) : reject(new Error('No image')),
    ),
  )
  if (highlight) {
    highlight.visible = true
    canvas.draw()
  }
  return picture
}
