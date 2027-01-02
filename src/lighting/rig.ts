/** All lights of the scene, kept up to date with the project. */
import {
  Box3,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  type Scene,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import type { EditorState, Level, Project } from '@/contracts'
import { activeLevel, registries, service } from '@/core'
import { CASTER_LAYER, casterGeometry } from './casters'
import { COEFFICIENTS, daylight, lightOutdoors } from './daylight'
import { createEnvironment } from './environment'
import { collectLamps, type Lamp, nearestLamps } from './lamps'
import { type CellMap, fillCells, LightGrid, mapCells } from './light-grid'
import { QUALITY } from './settings'
import { buildSpace, type Space } from './space'
import { type SunState, sunState } from './sun'
import { Sun } from './sun-light'

/** While something is dragged, calculating light may take at most this part of the time. */
const DRAG_SHARE = 0.25

type Inputs = {
  walls: Level['walls']
  nodes: Level['nodes']
  rooms: Level['rooms']
  openings: Level['openings']
  defaults: Project['defaults']
  openDoors: EditorState['openDoors']
}

const sameInputs = (a: Inputs | undefined, b: Inputs) =>
  !!a && (Object.keys(b) as (keyof Inputs)[]).every((key) => a[key] === b[key])

export class LightRig {
  readonly group = new Group()
  private sun = new Sun()
  private inside = new LightGrid(1)
  private outside = new LightGrid(0)
  private casters = new Mesh(undefined, new MeshBasicMaterial({ side: DoubleSide }))
  private pool: PointLight[] = []
  private environment: WebGLRenderTarget
  private maxTextureSize: number

  private inputs?: Inputs
  private space: Space = { rooms: [], barriers: [], height: 0.5 }
  private cells: CellMap | null = null
  private box = new Box3()
  private items?: Level['items']
  private lamps: Lamp[] = []
  private lampKey = ''
  private sunKey: unknown[] = []
  private filled = ''
  private filledAt = 0
  private fillTime = 0
  state: SunState = sunState({ sun: { elevation: 40, direction: 180, strength: 1 }, northAngle: 0 })

  constructor(renderer: WebGLRenderer) {
    const gl = renderer.getContext() as WebGL2RenderingContext
    this.maxTextureSize = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) as number
    this.environment = createEnvironment(renderer)
    this.casters.name = 'lighting.casters'
    this.casters.castShadow = true
    this.casters.frustumCulled = false
    this.casters.layers.set(CASTER_LAYER)
    this.sun.light.shadow.camera.layers.enable(CASTER_LAYER)
    // So large that everything outside the flat is in it.
    this.outside.boundingBox.set(new Vector3(-1e4, -1e4, -1e4), new Vector3(1e4, 1e4, 1e4))
    this.group.name = 'lighting.lights'
    this.group.add(this.sun.light, this.sun.light.target, this.inside, this.outside, this.casters)
  }

  attach(scene: Scene) {
    scene.environment = this.environment.texture
  }

  /**
   * Follows the project, the quality and the camera. Returns whether the light changed, and after
   * how many milliseconds to come back when a calculation was put off.
   */
  update(
    project: Project,
    { quality, openDoors }: Pick<EditorState, 'quality' | 'openDoors'>,
    scene: Scene,
    camera: Vector3,
    busy: boolean,
  ): { changed: boolean; later?: number } {
    const settings = QUALITY[quality]
    const level = activeLevel(project)
    const geometry = service('geometry')
    const { walls, nodes, rooms, openings } = level
    const inputs = { walls, nodes, rooms, openings, defaults: project.defaults, openDoors }
    let changed = false

    const moved = !sameInputs(this.inputs, inputs)
    if (moved) {
      const before = this.inputs
      const sameRooms =
        before?.walls === walls &&
        before.nodes === nodes &&
        before.rooms === rooms &&
        before.defaults === inputs.defaults
      this.inputs = inputs
      this.space = buildSpace(level, project.defaults, geometry, openDoors)
      if (!sameRooms) this.cells = mapCells(this.space, this.maxTextureSize)
      this.casters.geometry.dispose()
      this.casters.geometry = casterGeometry(level, project.defaults, geometry, openDoors)
      this.filled = ''
      changed = true
    }

    if (moved || this.items !== level.items) {
      this.items = level.items
      const box = flatBox(this.space, level)
      if (!box.equals(this.box)) {
        this.box = box
        this.sunKey = []
      }
      const lamps = collectLamps(level.items, (id) => registries.itemTypes.get(id))
      const key = JSON.stringify(lamps)
      if (key !== this.lampKey) {
        this.lampKey = key
        this.lamps = lamps
        changed = true
      }
    }

    const sunKey = [project.sun, project.northAngle, settings]
    if (sunKey.some((value, i) => value !== this.sunKey[i])) {
      this.sunKey = sunKey
      this.state = sunState(project)
      this.sun.set(this.state.vector, this.state.direct, this.box, settings.shadowMap)
      scene.environmentIntensity = this.state.base
      const outdoors = new Float32Array(COEFFICIENTS)
      lightOutdoors(this.state, outdoors)
      this.outside.write(1, 1, 1, outdoors)
      this.filled = ''
      changed = true
    }

    const drawn = nearestLamps(
      this.lamps,
      camera,
      this.space,
      settings.shadowLamps,
      new Set(this.pool.map((light) => light.name)),
    )
    this.drawLamps(drawn, settings.lampShadowMap)

    const wanted = `${this.lampKey}|${drawn.map(({ id }) => id).join()}`
    if (this.filled === wanted) return { changed }
    const wait = this.filledAt + this.fillTime / DRAG_SHARE - performance.now()
    if (busy && wait > 0) return { changed, later: wait }
    const start = performance.now()
    this.fill(drawn)
    this.filledAt = performance.now()
    this.fillTime = this.filledAt - start
    this.filled = wanted
    return { changed: true }
  }

  private fill(drawn: Lamp[]) {
    const { cells: map, inside } = this
    inside.visible = !!map
    if (!map) return
    const outdoors = new Float32Array(COEFFICIENTS)
    lightOutdoors(this.state, outdoors)
    const light = daylight(this.space, this.state, this.lamps, drawn)
    const { nx, ny, nz, cell, layer, min } = map
    inside.write(nx, ny, nz, fillCells(map, this.space, light, outdoors))
    inside.boundingBox.min.set(...min)
    inside.boundingBox.max.set(min[0] + nx * cell, ny * layer, min[2] + nz * cell)
  }

  private drawLamps(lamps: Lamp[], mapSize: number) {
    while (this.pool.length > lamps.length) {
      const light = this.pool.pop()
      light?.removeFromParent()
      light?.dispose()
    }
    lamps.forEach(({ id, position, power, body }, i) => {
      let light = this.pool[i]
      if (!light) {
        light = new PointLight()
        light.castShadow = true
        light.shadow.autoUpdate = false
        light.shadow.camera.layers.enable(CASTER_LAYER)
        light.shadow.camera.far = 30
        light.shadow.radius = 2.5
        light.shadow.normalBias = 0.015
        light.shadow.bias = -0.0005
        this.pool.push(light)
        this.group.add(light)
      }
      const { shadow } = light
      const { x, y, z } = position
      const same =
        light.name === id &&
        light.position.x === x &&
        light.position.y === y &&
        light.position.z === z &&
        shadow.camera.near === body &&
        shadow.mapSize.x === mapSize
      const peak = Math.max(...power)
      light.color.setRGB(power[0] / peak, power[1] / peak, power[2] / peak)
      light.intensity = peak * Math.PI
      if (same) return
      light.name = id
      light.position.set(x, y, z)
      shadow.camera.near = body
      shadow.camera.updateProjectionMatrix()
      if (shadow.mapSize.x !== mapSize) {
        shadow.mapSize.set(mapSize, mapSize)
        shadow.map?.depthTexture?.dispose()
        shadow.map?.dispose()
        shadow.map = null
      }
      shadow.needsUpdate = true
    })
  }

  /** Something that casts shadows changed. */
  renewShadows() {
    this.sun.light.shadow.needsUpdate = true
    for (const light of this.pool) light.shadow.needsUpdate = true
  }

  /** Before picture `index` of a resting view. */
  place(index: number) {
    this.sun.place(index)
  }

  dispose(scene: Scene) {
    if (scene.environment === this.environment.texture) scene.environment = null
    this.drawLamps([], 1)
    this.sun.dispose()
    this.inside.dispose()
    this.outside.dispose()
    this.casters.geometry.dispose()
    this.casters.material.dispose()
    this.environment.dispose()
  }
}

/** Walls and items, rounded outwards so that moving something a little doesn't move the shadow map. */
export function flatBox(space: Space, level: Level): Box3 {
  const box = new Box3()
  for (const { from, to, height } of space.barriers) {
    for (const p of [from, to]) {
      box.expandByPoint(new Vector3(p.x, 0, p.z)).expandByPoint(new Vector3(p.x, height, p.z))
    }
  }
  for (const { position: p, size } of Object.values(level.items)) {
    const reach = Math.hypot(size.x, size.z) / 2
    box
      .expandByPoint(new Vector3((p.x - reach) / 1000, p.y / 1000, (p.z - reach) / 1000))
      .expandByPoint(new Vector3((p.x + reach) / 1000, (p.y + size.y) / 1000, (p.z + reach) / 1000))
  }
  if (box.isEmpty()) box.set(new Vector3(-2, 0, -2), new Vector3(2, 2, 2))
  box.min.set(Math.floor(box.min.x), Math.min(0, Math.floor(box.min.y)), Math.floor(box.min.z))
  box.max.set(Math.ceil(box.max.x), Math.ceil(box.max.y * 2) / 2 + 0.25, Math.ceil(box.max.z))
  return box
}
