import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Color, type Matrix4, PCFShadowMap } from 'three'
import { editorStore, projectStore, useEditor, useProject } from '@/core'
import { Pipeline } from './pipeline'
import { initialQuality } from './quality'
import { LightRig } from './rig'
import { HURRY, isSoftwareRenderer, QUALITY } from './settings'
import { type Signature, signature } from './signature'
import { Used } from './used'

/**
 * Smoothed edges in front of the sky mix with the plain background of the scene. By day it stays as
 * it is; in the evening and at night it has to be dark, or everything gets a bright outline.
 */
const DUSK = new Color(0.45, 0.28, 0.22)
const NIGHT = new Color(0.016, 0.026, 0.065)

type Drawn = {
  rig: LightRig
  pipeline: Pipeline
  used: Used
  /** The background of the scene by day. */
  background?: Color
  /** What the averaged picture shows. */
  seen?: Signature & { view: Matrix4; projection: Matrix4; width: number; height: number }
  passes: number
  /** It was drawn with fewer pixels, so refining has to start again. */
  simple: boolean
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
/**
 * Refining waits this long. Otherwise it draws the scene and all shadows once more between any two
 * movements of the mouse.
 */
const STILL_MS = 100
/** A single hiccup, such as preparing a shader, doesn't make a computer slow. */
const SLOW_IN_A_ROW = 4
/** Pictures further apart than this don't belong to one movement. */
const PAUSE_MS = 2000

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
    const software = isSoftwareRenderer(gl.getContext())
    const initial = initialQuality(() => software)
    if (initial) editorStore.setState({ quality: initial })
    const rig = new LightRig(gl)
    const pipeline = new Pipeline(gl)
    const used = new Used()
    const mine: Drawn = {
      rig,
      pipeline,
      used,
      passes: 0,
      simple: false,
      request: 0,
      // Without a graphics card, finding out with full pictures would stop the page for seconds.
      frameAt: software ? performance.now() : Number.NEGATIVE_INFINITY,
      slow: software ? SLOW_IN_A_ROW : 0,
    }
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
      if (mine.background) scene.background = mine.background
      pipeline.dispose()
      used.release()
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
    if (seen?.look !== next.look) now.used.add(scene)
    if (changed || seen?.shapes !== next.shapes) rig.renewShadows()
    // A picture that is exported is never a simple one.
    const exact = scene.userData.exact === true
    const same =
      !changed &&
      !(exact && now.simple) &&
      seen?.look === next.look &&
      seen.view.equals(camera.matrixWorld) &&
      seen.projection.equals(camera.projectionMatrix) &&
      seen.width === width &&
      seen.height === height
    pipeline.sky = rig.state
    if (scene.background instanceof Color) {
      now.background ??= scene.background.clone()
      const { glow, dark } = rig.state
      scene.background.copy(now.background).lerp(NIGHT, dark).lerp(DUSK, glow)
    }

    const time = performance.now()
    const moving = time - now.frameAt < PAUSE_MS
    now.frameAt = time
    const hurry = now.slow >= SLOW_IN_A_ROW && moving && !same && !exact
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
      now.simple = hurry
      draw(hurry)
    }
    // Refining doesn't go through React Three Fiber, so every frame of it means a real change.
    const end = performance.now() + REFINE_MS + STILL_MS
    const refine = () => {
      if (now.passes >= settings.passes) return
      if (now.passes >= FEWEST_PASSES && performance.now() > end) return
      // Also while resting, so that a fast computer gets its full picture back.
      measure(performance.now())
      draw()
      now.request = requestAnimationFrame(refine)
    }
    now.rest = setTimeout(
      () => {
        // The simple picture has another size, so the average starts again.
        if (now.simple) now.passes = 0
        now.simple = false
        refine()
      },
      now.slow < SLOW_IN_A_ROW ? STILL_MS : REST_MS,
    )
  }, LAST)
  return null
}
