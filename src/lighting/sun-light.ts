/** The sun as a three.js light whose shadow covers exactly the flat. */
import { type Box3, DirectionalLight, Vector3 } from 'three'
import type { Rgb } from './sun'

/** Radius of the sun's disc in radians. Larger than the real one, for visibly soft shadows. */
const DISC = 0.022
const AWAY = 1

const corner = new Vector3()

export type ShadowArea = {
  left: number
  right: number
  top: number
  bottom: number
  near: number
  far: number
}

/** Extents of a box seen from a light at `light.position` looking at `light.target`. */
export function shadowArea(light: DirectionalLight, box: Box3): ShadowArea {
  const camera = light.shadow.camera
  light.updateMatrixWorld()
  light.target.updateMatrixWorld()
  camera.position.setFromMatrixPosition(light.matrixWorld)
  camera.lookAt(corner.setFromMatrixPosition(light.target.matrixWorld))
  camera.updateMatrixWorld()
  const min = new Vector3(Infinity, Infinity, Infinity)
  const max = new Vector3(-Infinity, -Infinity, -Infinity)
  for (let i = 0; i < 8; i++) {
    corner
      .set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      )
      .applyMatrix4(camera.matrixWorldInverse)
    min.min(corner)
    max.max(corner)
  }
  return { left: min.x, right: max.x, top: max.y, bottom: min.y, near: -max.z, far: -min.z }
}

export class Sun {
  readonly light = new DirectionalLight()
  private towards = new Vector3(0, 1, 0)
  private centre = new Vector3()
  private distance = 1
  private moved = false

  constructor() {
    this.light.name = 'lighting.sun'
    this.light.castShadow = true
    this.light.shadow.autoUpdate = false
  }

  set(vector: Rgb, direct: Rgb, box: Box3, mapSize: number) {
    const { light } = this
    const { shadow } = light
    const peak = Math.max(...direct)
    light.visible = peak > 0.01
    light.intensity = peak * Math.PI
    light.color.setRGB(direct[0] / (peak || 1), direct[1] / (peak || 1), direct[2] / (peak || 1))

    this.towards.set(...vector).normalize()
    box.getCenter(this.centre)
    this.distance = box.getSize(corner).length() / 2 + AWAY
    this.place(0)
    const area = shadowArea(light, box)
    // Room for the small turns in `place`.
    const spare = this.distance * DISC + 0.1
    const { camera } = shadow
    camera.left = area.left - spare
    camera.right = area.right + spare
    camera.top = area.top + spare
    camera.bottom = area.bottom - spare
    camera.near = Math.max(0.01, area.near - spare)
    camera.far = area.far + spare
    camera.updateProjectionMatrix()
    if (shadow.mapSize.x !== mapSize) {
      shadow.mapSize.set(mapSize, mapSize)
      shadow.map?.depthTexture?.dispose()
      shadow.map?.dispose()
      shadow.map = null
    }
    const texel = Math.max(camera.right - camera.left, camera.top - camera.bottom) / mapSize
    shadow.normalBias = 0.012 + texel * 1.6
    shadow.bias = -0.002 / (camera.far - camera.near)
    shadow.radius = Math.min(3, 0.015 / texel + 1)
    shadow.needsUpdate = true
  }

  /** Moves the light within the sun's disc for picture `index`; averaged, shadows get soft edges. */
  place(index: number) {
    const turned = index > 0
    const radius = turned ? DISC * Math.sqrt((index * 0.618034) % 1) : 0
    const angle = index * 2.399963
    const side = corner.set(0, 1, 0).cross(this.towards)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.normalize()
    const up = new Vector3().crossVectors(this.towards, side)
    this.light.position
      .copy(this.towards)
      .addScaledVector(side, radius * Math.cos(angle))
      .addScaledVector(up, radius * Math.sin(angle))
      .normalize()
      .multiplyScalar(this.distance)
      .add(this.centre)
    this.light.target.position.copy(this.centre)
    if (turned || this.moved) this.light.shadow.needsUpdate = true
    this.moved = turned
  }

  dispose() {
    this.light.shadow.dispose()
    this.light.dispose()
  }
}
