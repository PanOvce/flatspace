/**
 * The app as it is, plus `window.kit` for measuring it. Counts and times what the browser does
 * without changing the app.
 */
import '@/app/main'
import { samples } from '@fixtures'
import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  SphereGeometry,
  Vector2,
} from 'three'
import type { CameraPose, Project } from '@/contracts'
import { activeLevel, editorStore, projectStore, registries, service } from '@/core'
import { view } from '@/viewer3d/camera'
import { imported, lamps, large, type Model, mixed, small } from './projects'

// --- counting what goes to the graphics card ---

const count = { draws: 0, shadowDraws: 0, triangles: 0, pictures: 0, frames: 0, script: 0 }
let inShadows = false
let inFrame = false
const gpu: { gl: WebGL2RenderingContext; query: WebGLQuery }[] = []
let query: WebGLQuery | null = null
let timeGpu = false
/** TIME_ELAPSED_EXT, from EXT_disjoint_timer_query_webgl2. */
const TIME_ELAPSED = 0x88bf

const { prototype } = WebGL2RenderingContext
type Method = (...args: unknown[]) => unknown
function wrap(name: keyof WebGL2RenderingContext, before: (gl: never, args: never) => void) {
  const original = prototype[name] as Method
  Object.assign(prototype, {
    [name](this: WebGL2RenderingContext, ...args: unknown[]) {
      before(this as never, args as never)
      return original.apply(this, args)
    },
  })
}
function drawn(gl: WebGL2RenderingContext, vertices: number, copies = 1) {
  startQuery(gl)
  count.draws++
  if (inShadows) count.shadowDraws++
  count.triangles += (vertices / 3) * copies
}
function startQuery(gl: WebGL2RenderingContext) {
  if (!timeGpu || !inFrame || query) return
  if (!gl.getExtension('EXT_disjoint_timer_query_webgl2')) return
  query = gl.createQuery()
  if (!query) return
  gl.beginQuery(TIME_ELAPSED, query)
  gpu.push({ gl, query })
}
wrap('drawArrays', (gl, [, , n]: [number, number, number]) => drawn(gl, n))
wrap('drawElements', (gl, [, n]: [number, number]) => drawn(gl, n))
wrap('drawArraysInstanced', (gl, [, , n, c]: [number, number, number, number]) => drawn(gl, n, c))
wrap('drawElementsInstanced', (gl, a: [number, number, number, number, number]) =>
  drawn(gl, a[1], a[4]),
)

/** Canvases that had a 3D picture and are still in memory. */
const canvases: WeakRef<HTMLCanvasElement>[] = []
const getContext = HTMLCanvasElement.prototype.getContext as Method
Object.assign(HTMLCanvasElement.prototype, {
  getContext(this: HTMLCanvasElement, ...args: unknown[]) {
    const known = canvases.some((ref) => ref.deref() === this)
    if (args[0] === 'webgl2' && !known) canvases.push(new WeakRef(this))
    return getContext.apply(this, args)
  },
})

// --- timing frames ---

const nativeFrame = window.requestAnimationFrame.bind(window)
let asked = 0
window.requestAnimationFrame = (callback) => {
  asked++
  return nativeFrame((time) => {
    const start = performance.now()
    const before = count.draws
    inFrame = true
    try {
      callback(time)
    } finally {
      inFrame = false
      if (query) {
        gpu.at(-1)?.gl.endQuery(TIME_ELAPSED)
        query = null
      }
      count.script += performance.now() - start
      if (count.draws > before) count.frames++
    }
  })
}
const frame = () => new Promise<number>((resolve) => nativeFrame(resolve))
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const channel = new MessageChannel()
/** After the current frame and before the next one. Unlike a timer, this has no shortest time. */
const turn = () =>
  new Promise((resolve) => {
    channel.port1.onmessage = resolve
    channel.port2.postMessage(0)
  })

/**
 * Waits until nothing was drawn for longer than the app waits before refining. Counts looks, not
 * time, because preparing a shader can stop the page for longer than that.
 */
async function settled(still = 600) {
  let last = -1
  for (let quiet = 0, looks = 0; quiet < still / 50 && looks < 400; looks++) {
    quiet = count.draws === last ? quiet + 1 : 0
    last = count.draws
    await pause(50)
  }
}

async function gpuTimes() {
  const times: number[] = []
  for (const { gl, query } of gpu.splice(0)) {
    for (let i = 0; i < 100; i++) {
      if (gl.isContextLost() || gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break
      await pause(5)
    }
    if (!gl.isContextLost()) times.push(Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1e6)
    gl.deleteQuery(query)
  }
  return times
}

const sorted = (values: number[]) => [...values].sort((a, b) => a - b)
const at = (values: number[], part: number) =>
  sorted(values)[Math.min(values.length - 1, Math.floor(values.length * part))] ?? 0

function watchShadows() {
  const map = view.canvas?.renderer.shadowMap
  if (!map || 'watched' in map) return
  const { render } = map
  Object.assign(map, {
    watched: true,
    render: (...args: Parameters<typeof render>) => {
      // The passes that only work on the finished picture come through here too.
      if (args[1] === view.canvas?.scene) count.pictures++
      inShadows = true
      render.apply(map, args)
      inShadows = false
    },
  })
}

// --- models made here ---

async function addModel(name: string, root: Group): Promise<Model> {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
  const data = (await new GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer
  const file = new File([data], `${name}.glb`, { type: 'model/gltf-binary' })
  const models = service('models')
  const { info } = await models.inspect(file)
  return models.add(file, info)
}

function texture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  for (let i = 0; i < 64; i++) {
    context.fillStyle = `hsl(${i * 7} 40% ${40 + (i % 5) * 8}%)`
    context.fillRect((i % 8) * 128, Math.floor(i / 8) * 128, 128, 128)
  }
  return new CanvasTexture(canvas)
}

/** 24 meshes with 4 materials, 10 000 triangles. */
function manyParts() {
  const root = new Group()
  const materials = ['#8a5a3c', '#d8cfc0', '#4c5154', '#5b8a72'].map(
    (color, i) => new MeshStandardMaterial({ color, name: `part ${i}` }),
  )
  for (let i = 0; i < 24; i++) {
    const shape = i % 4 ? new BoxGeometry(0.18, 0.1, 0.18) : new SphereGeometry(0.09, 40, 21)
    const mesh = new Mesh(shape, materials[i % 4])
    mesh.position.set((i % 3) * 0.25, 0.1 + Math.floor(i / 9) * 0.3, (Math.floor(i / 3) % 3) * 0.25)
    root.add(mesh)
  }
  return root
}

/** One mesh with 250 000 triangles and a texture. */
function manyTriangles() {
  const material = new MeshStandardMaterial({ map: texture(), name: 'shell' })
  return new Group().add(new Mesh(new SphereGeometry(0.5, 500, 251), material))
}

let models: Promise<[Model, Model]> | undefined
async function create(name: string): Promise<Project> {
  const sample = Object.entries(samples).find(([key]) => key === name)?.[1]
  if (sample) return sample()
  const types = [...registries.itemTypes.list()]
  if (name === 'mixed') return mixed(types)
  if (name === 'small') return small(types)
  if (name === 'lamps') return lamps(types)
  if (name === 'large') return large(types)
  models ??= Promise.all([addModel('parts', manyParts()), addModel('heavy', manyTriangles())])
  return imported(...(await models))
}

// --- moving and editing ---

/** Through the middle row of doorways while looking round once. Same poses on every computer. */
function pose(part: number): CameraPose {
  return {
    position: { x: 1500 + part * 11_000, y: 1650, z: 2300 },
    yaw: -90 + Math.sin(part * 2 * Math.PI) * 110,
    pitch: -12,
  }
}

const kit = {
  view,
  service,
  editorStore,
  projectStore,
  settled,

  async open(name: string, mode: 'plan' | 'walk' | 'fly' = 'plan') {
    const project = await create(name)
    const start = performance.now()
    projectStore.load(project)
    editorStore.setState({ mode, selection: [] })
    if (mode !== 'plan') await kit.firstPicture()
    else await frame().then(frame)
    return performance.now() - start
  },
  async firstPicture() {
    const before = count.draws
    while (count.draws === before || !view.canvas) await frame()
    watchShadows()
  },
  async mode(mode: 'plan' | 'walk' | 'fly') {
    const start = performance.now()
    editorStore.setState({ mode })
    if (mode !== 'plan') await kit.firstPicture()
    else await frame().then(frame)
    return performance.now() - start
  },

  /** Changes an open plan to 3D and says how long the page can't react to anything. */
  async firstOpening(name: string) {
    await kit.open(name)
    await pause(300)
    const blocks: number[] = []
    const observer = new PerformanceObserver((list) => {
      for (const { duration } of list.getEntries()) blocks.push(duration)
    })
    observer.observe({ type: 'longtask' })
    const shown = await kit.mode('walk')
    await settled()
    observer.disconnect()
    return { shown, longest: Math.max(0, ...blocks), blocked: blocks.reduce((a, b) => a + b, 0) }
  },

  renderer() {
    const gl = view.canvas?.renderer.getContext()
    if (!gl) return 'none'
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  },

  /** Moves the camera like a mouse does: between two frames, not inside one. */
  async move(frames: number) {
    const { setCameraPose } = service('viewer')
    setCameraPose(pose(0))
    await settled(100)
    for (let i = 0; i < 10; i++) {
      setCameraPose(pose(i / frames))
      await frame()
    }
    await gpuTimes()
    Object.assign(count, { draws: 0, shadowDraws: 0, triangles: 0, pictures: 0, script: 0 })
    timeGpu = true
    const times: number[] = []
    let last = performance.now()
    for (let i = 0; i < frames; i++) {
      setCameraPose(pose(i / frames))
      await frame()
      await turn()
      const now = performance.now()
      times.push(now - last)
      last = now
    }
    timeGpu = false
    const result = { ...count }
    const graphics = await gpuTimes()
    const each = (value: number) => value / frames
    return {
      median: at(times, 0.5),
      p95: at(times, 0.95),
      script: each(result.script),
      gpu: graphics.length ? graphics.reduce((a, b) => a + b, 0) / frames : Number.NaN,
      pictures: each(result.pictures),
      draws: each(result.draws),
      shadowDraws: each(result.shadowDraws),
      triangles: each(result.triangles),
    }
  },

  /** What happens in a second in which nobody does anything. */
  async idle() {
    await settled()
    const before = { ...count }
    asked = 0
    await pause(1000)
    return { draws: count.draws - before.draws, frames: asked }
  },

  /** From an edit to the end of the frame that shows it, with the 3D view open. */
  async edits(kind: 'corner' | 'item' | 'paint', times: number) {
    const store = projectStore.getState
    const level = activeLevel(store().project)
    const first = <T>(entries: Record<string, T>) => Object.entries(entries)[0] as [string, T]
    const corner = Object.entries(level.nodes)[1] as [string, { x: number; y: number }]
    const [item, { position }] = first(level.items)
    const [wall] = first(level.walls)
    const shown: number[] = []
    const edit: number[] = []
    const draws: number[] = []
    for (let i = 0; i < times; i++) {
      await pause(120)
      const before = count.draws
      const start = performance.now()
      projectStore.edit('performance', (draft) => {
        const by = ((i % 2) + 1) * 40
        const node = draft.nodes[corner[0]]
        const moved = draft.items[item]
        if (kind === 'corner' && node) node.x = corner[1].x + by
        if (kind === 'item' && moved) moved.position = { ...position, x: position.x + by }
        const side = draft.walls[wall]?.right
        if (kind === 'paint' && side) side.base.tint = i % 2 ? '#d8cfc0' : '#5b8a72'
      })
      edit.push(performance.now() - start)
      while (count.draws === before) await frame()
      await turn()
      shown.push(performance.now() - start)
      draws.push(count.draws - before)
    }
    return {
      edit: at(edit, 0.5),
      shown: at(shown, 0.5),
      worst: at(shown, 1),
      draws: at(draws, 0.5),
    }
  },

  /** A place on the screen where the pointer hits a floor item that can be dragged. */
  grip(): { x: number; y: number } | undefined {
    const { canvas } = view
    if (!canvas) return
    const box = canvas.renderer.domElement.getBoundingClientRect()
    const level = activeLevel(projectStore.getState().project)
    const ray = new Raycaster()
    for (let y = 0.5; y < 0.9; y += 0.05) {
      for (let x = 0.3; x < 0.7; x += 0.05) {
        ray.setFromCamera(new Vector2(2 * x - 1, 1 - 2 * y), canvas.camera)
        const [hit] = ray.intersectObjects(canvas.scene.children, true)
        let id: unknown
        for (let node = hit?.object ?? null; node; node = node.parent) id ??= node.userData.itemId
        const item = typeof id === 'string' ? level.items[id] : undefined
        if (item && item.position.y === 0) {
          return { x: box.left + x * box.width, y: box.top + y * box.height }
        }
      }
    }
  },

  /** The same in the plan: a place where the pointer hits an item or a wall inside the flat. */
  planGrip(kind: 'item' | 'wall') {
    const level = activeLevel(projectStore.getState().project)
    for (const element of document.querySelectorAll(`[data-kind=${kind}]`)) {
      const wall = level.walls[element.getAttribute('data-id') ?? '']
      if (wall?.thickness === 300) continue
      const box = element.getBoundingClientRect()
      const [x, y] = [box.left + box.width / 2, box.top + box.height * 0.3]
      if (document.elementFromPoint(x, y)?.closest('[data-kind]') === element) return { x, y }
    }
  },

  frame: async () => {
    await frame()
    await turn()
  },

  async storage(name: string) {
    const project = await create(name)
    const storage = service('storage')
    const time = async (run: () => Promise<unknown>) => {
      const start = performance.now()
      await run()
      return performance.now() - start
    }
    const save = await time(() => storage.saveProject(project))
    const changed = { ...project, name: 'changed' }
    const again = await time(() => storage.saveProject(changed))
    const load = await time(() => storage.loadProject(project.id))
    const list = await time(() => storage.listProjects())
    const bytes = JSON.stringify(project).length
    await storage.deleteProject(project.id)
    return { save, again, load, list, bytes }
  },

  /** The refined picture from one place, as a data URL. */
  async picture(pose: CameraPose, sun: Project['sun']) {
    projectStore.edit('performance', (_, project) => {
      project.sun = { ...sun }
    })
    service('viewer').setCameraPose(pose)
    await settled()
    const blob = await service('viewer').capturePng()
    return new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.readAsDataURL(blob)
    })
  },

  /** Canvases still in memory, and what the open 3D view holds on the graphics card. */
  kept() {
    const memory = view.canvas?.renderer.info.memory
    return {
      canvases: canvases.filter((ref) => ref.deref()).length,
      geometries: memory?.geometries ?? 0,
      textures: memory?.textures ?? 0,
    }
  },
}

export type Kit = typeof kit
Object.assign(window, { kit })
