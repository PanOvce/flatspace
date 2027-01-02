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
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const renderer = new WebGLRenderer({ canvas: ref.current, alpha: true, antialias: true })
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
    }
  }, [root, turn])
  return <canvas className="w-full rounded-xl bg-stone-100" width="600" height="400" ref={ref} />
}
