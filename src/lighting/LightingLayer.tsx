import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { type Matrix4, PCFShadowMap } from 'three'
import { editorStore, projectStore, useEditor, useProject } from '@/core'
import { Pipeline } from './pipeline'
import { LightRig } from './rig'
import { HURRY, isSoftwareRenderer, QUALITY } from './settings'
import { type Signature, signature } from './signature'

type Drawn = {
  rig: LightRig
  pipeline: Pipeline
  /** What the averaged picture shows. */
  seen?: Signature & { view: Matrix4; projection: Matrix4; width: number; height: number }
  passes: number
  request: number
  /** When the last frame was, and how many full pictures in a row were slow. */
  frameAt: number
  slow: number
  later?: ReturnType<typeof setTimeout>
  rest?: ReturnType<typeof setTimeout>
}

/** Any positive priority turns off the normal drawing; after everything that moves the scene. */
const LAST = 100
/** A slow computer stops refining after this time, so that it isn't kept busy. */
const REFINE_MS = 3000
const FEWEST_PASSES = 4
/** Moving pictures that take longer than this are drawn simply, until the camera rests this long. */
const SLOW_MS = 60
const REST_MS = 500
/** A single hiccup, such as preparing a shader, doesn't make a computer slow. */
const SLOW_IN_A_ROW = 4
/** Pictures further apart than this don't belong to one movement. */
const PAUSE_MS = 2000

/** Chosen once, so that it never undoes what the user picks later. */
let qualityChosen = false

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
    if (!qualityChosen && isSoftwareRenderer(gl.getContext())) {
      editorStore.setState({ quality: 'low' })
    }
    qualityChosen = true
    const rig = new LightRig(gl)
    const pipeline = new Pipeline(gl)
    const mine: Drawn = { rig, pipeline, passes: 0, request: 0, frameAt: 0, slow: 0 }
    drawn.current = mine
    rig.attach(scene)
    scene.add(rig.group)
    invalidate()
    return () => {
      drawn.current = null
      cancelAnimationFrame(mine.request)
      clearTimeout(mine.later)
      clearTimeout(mine.rest)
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
    clearTimeout(now.rest)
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

    const time = performance.now()
    const moving = time - now.frameAt < PAUSE_MS
    now.frameAt = time
    const hurry = now.slow >= SLOW_IN_A_ROW && moving && !same
    // The next frame can only start when this one is drawn, so this is how long it really takes.
    // Simple pictures say nothing about full ones.
    const measure = (start: number) =>
      requestAnimationFrame(() => {
        now.slow = performance.now() - start > SLOW_MS ? now.slow + 1 : 0
      })
    if (!hurry) measure(time)

    const draw = (simple = false) => {
      rig.place(now.passes)
      pipeline.draw(scene, camera, simple ? HURRY : settings, now.passes)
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
      draw(hurry)
    }
    // Refining doesn't go through React Three Fiber, so every frame of it means a real change.
    const end = performance.now() + REFINE_MS
    const refine = () => {
      if (now.passes >= settings.passes) return
      if (now.passes >= FEWEST_PASSES && performance.now() > end) return
      // Also while resting, so that a fast computer gets its full picture back.
      measure(performance.now())
      draw()
      now.request = requestAnimationFrame(refine)
    }
    if (now.slow < SLOW_IN_A_ROW) {
      now.request = requestAnimationFrame(refine)
      return
    }
    now.rest = setTimeout(() => {
      // The simple picture has another size, so the average starts again.
      if (hurry) now.passes = 0
      refine()
    }, REST_MS)
  }, LAST)
  return null
}
