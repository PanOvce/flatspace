import { useEffect, useRef } from 'react'
import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  type Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { toRadians } from '@/contracts'
export default function Preview({ root, turn }: { root: Object3D; turn: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    // A canvas of its own every time, because the old one can't be used again once it is freed.
    const renderer = new WebGLRenderer({ alpha: true, antialias: true })
    renderer.setSize(600, 400, false)
    renderer.domElement.className = 'w-full rounded-xl bg-stone-100'
    ref.current.append(renderer.domElement)
    const scene = new Scene()
    const light = new DirectionalLight(0xffffff, 2)
    light.position.set(3, 5, 4)
    scene.add(light, new HemisphereLight(0xffffff, 0x998877, 2), root)
    root.rotation.y = toRadians(turn)
    const box = new Box3().setFromObject(root, true)
    const centre = box.getCenter(new Vector3())
    const span = box.getSize(new Vector3()).length()
    const camera = new PerspectiveCamera(35, 1.5, span / 100, span * 10)
    camera.position
      .copy(centre)
      .add(new Vector3(0.35, 0.38, 1).normalize().multiplyScalar(span * 1.8))
    camera.lookAt(centre)
    renderer.render(scene, camera)
    return () => {
      scene.remove(root)
      renderer.dispose()
      // Browsers allow few open 3D canvases, and a batch of imports would close the main one.
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [root, turn])
  return <div ref={ref} />
}
