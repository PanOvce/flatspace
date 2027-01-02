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
import type { Defaults, EditorState, Id, Level, Project, RoomShape, WallShape } from '@/contracts'
import { activeLevel, registries, service } from '@/core'
import { CASTER_LAYER, casterGeometry } from './casters'
import { COEFFICIENTS, type Daylight, daylight, lightOutdoors } from './daylight'
import { createEnvironment } from './environment'
import { collectLamps, type Lamp, nearestLamps } from './lamps'
import { type CellMap, fillLattices, LightGrid, mapCells, withoutLamps } from './light-grid'
import { QUALITY } from './settings'
import { buildSpace, type Space } from './space'
import { type SunState, sunState } from './sun'
import { Sun } from './sun-light'

/** An edit is shown before its light, if calculating that takes longer than this. */
const QUICK_MS = 5
/** While something is dragged, calculating light may take at most this part of the time. */
const DRAG_SHARE = 0.25

type Shapes = {
  walls: Record<Id, WallShape>
  rooms: Record<Id, RoomShape>
  /** Heights as text, and openings as text. */
  heights: string
  openings: string
}

/**
 * What the light depends on. Shapes that come out the same stay the same object, so this tells a
 * moved wall from one that was only painted.
 */
function shapesOf(level: Level, defaults: Defaults, openDoors: EditorState['openDoors']): Shapes {
  const geometry = service('geometry')
  return {
    walls: geometry.wallShapes(level, defaults),
    rooms: geometry.roomShapes(level),
    heights: JSON.stringify([
      defaults.wallHeight,
      Object.entries(level.rooms).map(([id, { ceilingHeight }]) => [id, ceilingHeight]),
      Object.entries(level.walls).map(([id, { height, thickness }]) => [id, height, thickness]),
    ]),
    openings: JSON.stringify(
      Object.entries(level.openings).map(([id, o]) => [
        id,
        o.wallId,
        o.kind,
        o.offset,
        o.width,
        o.height,
        o.sill,
        o.kind === 'door' && !!openDoors[id],
      ]),
    ),
  }
}

const sameItems = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((value, i) => value === b[i])

export class LightRig {
  readonly group = new Group()
  private sun = new Sun()
  private inside = new LightGrid(1)
  private outside = new LightGrid(0)
  private casters = new Mesh(undefined, new MeshBasicMaterial({ side: DoubleSide }))
  private pool: PointLight[] = []
  private environment: WebGLRenderTarget
  private maxTextureSize: number

  private inputs: unknown[] = []
  private shapes?: Shapes
  private space: Space = { rooms: [], barriers: [], height: 0.5 }
  /** Undefined until it is needed again. */
  private cells?: CellMap | null
  /** The light of all lamps, before those that are drawn are taken away. */
  private full?: { light: Daylight; values: Float32Array[] }
  /** Rooms from which a drawn lamp was taken away. */
  private reduced = new Set<number>()
  private box = new Box3()
  private items?: Level['items']
  private lamps: Lamp[] = []
  private lampKey = ''
  private sunKey: unknown[] = []
  private filled = ''
  private filledAt = 0
  private projectId = ''
  private putOff = false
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
    const inputs = [walls, nodes, rooms, openings, project.defaults, openDoors]
    let changed = false

    let moved = false
    const before = this.shapes
    if (!sameItems(this.inputs, inputs)) {
      this.inputs = inputs
      const shapes = shapesOf(level, project.defaults, openDoors)
      moved = !before || !sameItems(Object.values(before), Object.values(shapes))
      this.shapes = shapes
    }
    if (moved) {
      const { shapes } = this
      const sameRooms =
        before?.walls === shapes?.walls &&
        before?.rooms === shapes?.rooms &&
        before?.heights === shapes?.heights
      this.space = buildSpace(level, project.defaults, geometry, openDoors)
      if (!sameRooms) this.cells = undefined
      this.casters.geometry.dispose()
      this.casters.geometry = casterGeometry(level, project.defaults, geometry, openDoors)
      this.full = undefined
      changed = true
    }

    if (moved || this.items !== level.items || project.sun !== this.sunKey[0]) {
      this.items = level.items
      const box = flatBox(this.space, level)
      if (!box.equals(this.box)) {
        this.box = box
        this.sunKey.length = 2
      }
      const { sky } = sunState(project)
      const lamps = collectLamps(level.items, (id) => registries.itemTypes.get(id), sky)
      const key = JSON.stringify(lamps)
      if (key !== this.lampKey) {
        this.lampKey = key
        this.lamps = lamps
        this.full = undefined
        changed = true
      }
    }

    const sunKey = [project.sun, project.northAngle, settings]
    if (!sameItems(sunKey, this.sunKey)) {
      // A new size of the flat or another quality changes its shadows, not the light.
      if (project.sun !== this.sunKey[0] || project.northAngle !== this.sunKey[1]) {
        this.full = undefined
      }
      this.sunKey = sunKey
      this.state = sunState(project)
      this.sun.set(this.state.vector, this.state.direct, this.box, settings.shadowMap)
      scene.environmentIntensity = this.state.base
      const outdoors = new Float32Array(COEFFICIENTS)
      lightOutdoors(this.state, outdoors)
      this.outside.writeEven(outdoors)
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

    const wanted = drawn.map(({ id }) => id).join()
    if (this.full && this.filled === wanted) return { changed }
    const wait = this.filledAt + this.fillTime / DRAG_SHARE - performance.now()
    if (busy && wait > 0) return { changed, later: wait }
    // Not when other lamps are drawn: they would be missing for a moment, or shine twice.
    const shown = this.projectId === project.id && this.filled === wanted
    this.putOff = shown && !this.putOff && this.fillTime > QUICK_MS
    if (this.putOff) return { changed, later: 0 }
    this.projectId = project.id
    const start = performance.now()
    this.fill(drawn)
    this.filledAt = performance.now()
    this.fillTime = this.filledAt - start
    this.filled = wanted
    return { changed: true }
  }

  private fill(drawn: Lamp[]) {
    const { inside } = this
    if (this.cells === undefined) this.cells = mapCells(this.space, this.maxTextureSize)
    const { cells: map } = this
    const all = !this.full
    if (!this.full) {
      const light = daylight(this.space, this.state, this.lamps)
      this.full = { light, values: map ? fillLattices(map, light) : [] }
    }
    inside.visible = !!map
    if (!map) return
    const { light, values } = this.full
    const outdoors = new Float32Array(COEFFICIENTS)
    lightOutdoors(this.state, outdoors)
    const mine = light.lamps.filter((_, i) => drawn.includes(this.lamps[i] as Lamp))
    const rest = withoutLamps(map, values, mine)
    // Walking past a lamp only changes the rooms it shines into.
    const touched = all ? undefined : new Set([...this.reduced, ...rest.rooms])
    this.reduced = rest.rooms
    inside.write(map, rest.values, outdoors, touched)
    const { nx, ny, nz, cell, layer, min } = map
    inside.boundingBox.min.set(...min)
    inside.boundingBox.max.set(min[0] + nx * cell, min[1] + ny * layer, min[2] + nz * cell)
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
    this.group.updateMatrixWorld()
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
