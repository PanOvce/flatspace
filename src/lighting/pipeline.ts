/**
 * Draws the scene with soft darkening in corners and the final colours. While the camera rests, it
 * averages more pictures, each with slightly moved pixels, sun and grain, and then stops.
 */
import {
  BufferGeometry,
  type Camera,
  DepthTexture,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { pictureSize, type QualitySettings } from './settings'
import {
  BLUR_FRAGMENT,
  COMPOSE_FRAGMENT,
  OCCLUSION_FRAGMENT,
  PRESENT_FRAGMENT,
  SCREEN_VERTEX,
} from './shaders'
import type { SunState } from './sun'

const pass = (fragmentShader: string, uniforms: Record<string, unknown>, blend = false) =>
  new ShaderMaterial({
    vertexShader: SCREEN_VERTEX,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])),
    depthTest: false,
    depthWrite: false,
    transparent: blend,
  })

const bufferOf = (filter: typeof LinearFilter | typeof NearestFilter) =>
  new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: filter,
    magFilter: filter,
    depthBuffer: false,
  })

export class Pipeline {
  private picture = new WebGLRenderTarget(1, 1)
  private occlusion = bufferOf(NearestFilter)
  private blurred = bufferOf(NearestFilter)
  private sum = bufferOf(LinearFilter)
  private occlusionPass = pass(OCCLUSION_FRAGMENT, {
    tDepth: null,
    inverseProjection: new Matrix4(),
    texel: new Vector2(),
    aspect: 1,
    phase: 0,
  })
  private blurPass = pass(BLUR_FRAGMENT, { tOcclusion: null, texel: new Vector2() })
  private composePass = pass(
    COMPOSE_FRAGMENT,
    {
      tColor: null,
      tDepth: null,
      tOcclusion: null,
      occlusionTexel: new Vector2(),
      nearFar: new Vector2(),
      sky: 1,
      glow: 0,
      dark: 0,
      sun: new Vector2(),
      inverseProjection: new Matrix4(),
      cameraWorld: new Matrix4(),
      weight: 1,
    },
    true,
  )
  private presentPass = pass(PRESENT_FRAGMENT, { tPicture: null })
  private screen: Mesh<BufferGeometry, ShaderMaterial>
  private screenScene = new Scene()
  private screenCamera = new PerspectiveCamera()
  private settings?: QualitySettings
  private canvasSize = new Vector2()

  /** True while this draws, to tell its own drawing from that of others. */
  drawing = false

  constructor(private renderer: WebGLRenderer) {
    const triangle = new BufferGeometry()
    triangle.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    )
    this.screen = new Mesh(triangle, this.presentPass)
    this.screen.frustumCulled = false
    this.screenScene.add(this.screen)
  }

  /** What the sky behind the flat looks like. */
  set sky({ sky, glow, dark, vector }: SunState) {
    this.set(this.composePass, 'sky', sky)
    this.set(this.composePass, 'glow', glow)
    this.set(this.composePass, 'dark', dark)
    const towards = this.composePass.uniforms.sun?.value as Vector2
    towards.set(vector[0], vector[2]).normalize()
  }

  private set(material: ShaderMaterial, name: string, value: unknown) {
    const uniform = material.uniforms[name]
    if (uniform) uniform.value = value
  }
  private vector(material: ShaderMaterial, name: string, x: number, y: number) {
    this.set(material, name, new Vector2(x, y))
  }

  /** Follows the canvas size and the quality. */
  private prepare(settings: QualitySettings) {
    this.renderer.getDrawingBufferSize(this.canvasSize)
    const [width, height] = pictureSize(this.canvasSize.x, this.canvasSize.y, settings.pixels)
    if (this.settings !== settings) {
      this.settings = settings
      this.picture.depthTexture?.dispose()
      this.picture.dispose()
      this.picture = new WebGLRenderTarget(width, height, {
        type: HalfFloatType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        samples: settings.msaa,
        depthTexture: new DepthTexture(width, height),
      })
      this.occlusionPass.defines = { SAMPLES: settings.aoSamples }
      this.occlusionPass.needsUpdate = true
    }
    if (this.sum.width === width && this.sum.height === height) return
    this.picture.setSize(width, height)
    this.sum.setSize(width, height)
    const w = Math.ceil(width / 2)
    const h = Math.ceil(height / 2)
    this.occlusion.setSize(w, h)
    this.blurred.setSize(w, h)
    this.vector(this.occlusionPass, 'texel', 1 / width, 1 / height)
    this.set(this.occlusionPass, 'aspect', width / height)
    this.vector(this.blurPass, 'texel', 1 / w, 1 / h)
    this.vector(this.composePass, 'occlusionTexel', 1 / w, 1 / h)
  }

  private run(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.screen.material = material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.screenScene, this.screenCamera)
  }

  /**
   * Draws picture number `index` of a resting view; number 0 starts again. World matrices must be
   * current.
   */
  draw(scene: Scene, camera: Camera, settings: QualitySettings, index: number) {
    const { renderer } = this
    const { projectionMatrix, projectionMatrixInverse } = camera
    const target = renderer.getRenderTarget()
    const { autoClear } = renderer
    const { matrixWorldAutoUpdate } = scene
    this.drawing = true
    scene.matrixWorldAutoUpdate = false
    this.prepare(settings)
    const e = projectionMatrix.elements
    const [x, y] = [e[8] as number, e[9] as number]
    try {
      if (index) {
        // Move by a fraction of a pixel. Put back below, because others read this matrix too.
        e[8] = x + (2 * (((index * 0.754877666) % 1) - 0.5)) / this.sum.width
        e[9] = y + (2 * (((index * 0.569840296) % 1) - 0.5)) / this.sum.height
        projectionMatrixInverse.copy(projectionMatrix).invert()
      }
      renderer.autoClear = true
      renderer.setRenderTarget(this.picture)
      renderer.render(scene, camera)

      renderer.autoClear = false
      const depth = this.picture.depthTexture as Texture
      this.set(this.occlusionPass, 'tDepth', depth)
      this.set(this.occlusionPass, 'phase', index * 2.399963)
      this.set(this.occlusionPass, 'inverseProjection', projectionMatrixInverse)
      this.run(this.occlusionPass, this.occlusion)
      this.set(this.blurPass, 'tOcclusion', this.occlusion.texture)
      this.run(this.blurPass, this.blurred)
      this.set(this.composePass, 'tColor', this.picture.texture)
      this.set(this.composePass, 'tDepth', depth)
      this.set(this.composePass, 'tOcclusion', this.blurred.texture)
      this.set(this.composePass, 'inverseProjection', projectionMatrixInverse)
      this.set(this.composePass, 'cameraWorld', camera.matrixWorld)
      const { near = 0.05, far = 200 } = camera as PerspectiveCamera
      this.vector(this.composePass, 'nearFar', near, far)
      this.set(this.composePass, 'weight', 1 / (index + 1))
      this.run(this.composePass, this.sum)
      this.present()
    } finally {
      e[8] = x
      e[9] = y
      if (index) projectionMatrixInverse.copy(projectionMatrix).invert()
      scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate
      renderer.autoClear = autoClear
      renderer.setRenderTarget(target)
      this.drawing = false
    }
  }

  /** Puts the finished picture on the canvas once more. */
  present() {
    const { renderer, drawing } = this
    const target = renderer.getRenderTarget()
    const { autoClear } = renderer
    this.drawing = true
    renderer.autoClear = false
    this.set(this.presentPass, 'tPicture', this.sum.texture)
    this.run(this.presentPass, null)
    renderer.autoClear = autoClear
    renderer.setRenderTarget(target)
    this.drawing = drawing
  }

  dispose() {
    this.picture.depthTexture?.dispose()
    for (const target of [this.picture, this.occlusion, this.blurred, this.sum]) target.dispose()
    for (const material of [
      this.occlusionPass,
      this.blurPass,
      this.composePass,
      this.presentPass,
    ]) {
      material.dispose()
    }
    this.screen.geometry.dispose()
  }
}
