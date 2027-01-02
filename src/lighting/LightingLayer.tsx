import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { type Matrix4, PCFShadowMap } from 'three'
import { editorStore, projectStore, useEditor, useProject } from '@/core'
import { Pipeline } from './pipeline'
import { LightRig } from './rig'
import { QUALITY } from './settings'
import { type Signature, signature } from './signature'

type Drawn = {
  rig: LightRig
  pipeline: Pipeline
  /** What the averaged picture shows. */
  seen?: Signature & { view: Matrix4; projection: Matrix4; width: number; height: number }
  passes: number
  request: number
  later?: ReturnType<typeof setTimeout>
}

/** Any positive priority turns off the normal drawing; after everything that moves the scene. */
const LAST = 100
/** A slow computer stops refining after this time, so that it isn't kept busy. */
const REFINE_MS = 3000
const FEWEST_PASSES = 4

export function LightingLayer() {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const invalidate = useThree((state) => state.invalidate)
  const project = useProject((current) => current)
  const quality = useEditor((state) => state.quality)
  const openDoors = useEditor((state) => state.openDoors)
  const drawn = useRef<Drawn>(null)

  useLayoutEffect(() => {
    // React Three Fiber asks for a kind that three.js removed.
    gl.shadowMap.type = PCFShadowMap
    const rig = new LightRig(gl)
    const pipeline = new Pipeline(gl)
    const mine: Drawn = { rig, pipeline, passes: 0, request: 0 }
    drawn.current = mine
    rig.attach(scene)
    scene.add(rig.group)
    invalidate()
    return () => {
      drawn.current = null
      cancelAnimationFrame(mine.request)
      clearTimeout(mine.later)
      rig.group.removeFromParent()
      rig.dispose(scene)
      pipeline.dispose()
    }
  }, [gl, scene, invalidate])

  // biome-ignore lint/correctness/useExhaustiveDependencies: these change the light
  useEffect(() => invalidate(), [project, quality, openDoors, invalidate])

  useFrame(({ camera }) => {
    const now = drawn.current
    if (!now) return
    const { rig, pipeline } = now
    cancelAnimationFrame(now.request)
    clearTimeout(now.later)
    const settings = QUALITY[editorStore.getState().quality]
    const { project: current, busy } = projectStore.getState()
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    const { changed, later } = rig.update(
      current,
      editorStore.getState(),
      scene,
      camera.position,
      busy,
    )
    if (later !== undefined) now.later = setTimeout(() => invalidate(), later)

    const next = signature(scene)
    const { seen } = now
    const { width, height } = gl.domElement
    if (changed || seen?.shapes !== next.shapes) rig.renewShadows()
    const same =
      !changed &&
      seen?.look === next.look &&
      seen.view.equals(camera.matrixWorld) &&
      seen.projection.equals(camera.projectionMatrix) &&
      seen.width === width &&
      seen.height === height
    pipeline.sky = rig.state.sky

    const draw = () => {
      rig.place(now.passes)
      pipeline.draw(scene, camera, settings, now.passes)
      now.passes++
    }
    if (same) {
      pipeline.present()
    } else {
      now.seen = {
        ...next,
        view: camera.matrixWorld.clone(),
        projection: camera.projectionMatrix.clone(),
        width,
        height,
      }
      now.passes = 0
      draw()
    }
    // Refining doesn't go through React Three Fiber, so every frame of it means a real change.
    const end = performance.now() + REFINE_MS
    const refine = () => {
      if (now.passes >= settings.passes) return
      if (now.passes >= FEWEST_PASSES && performance.now() > end) return
      draw()
      now.request = requestAnimationFrame(refine)
    }
    now.request = requestAnimationFrame(refine)
  }, LAST)
  return null
}
