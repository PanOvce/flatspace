/** Development only: shows `?type=<id>` alone, for render.ts. Not part of the published site. */
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { type Group, Mesh, MeshStandardMaterial, type PerspectiveCamera } from 'three'
import { type MaterialsService, toMetres } from '@/contracts'
import { moduleContext, registries, service } from '@/core'
import catalogue from '../module'

// Flat colours are enough here, and other modules can't be imported.
const materials: MaterialsService = {
  forSurface: ({ tint = '#ffffff', materialId }) => {
    const glass = materialId === 'materials.clearGlass'
    return new MeshStandardMaterial({
      color: tint,
      roughness: 0.8,
      ...(glass && { transparent: true, opacity: 0.25 }),
    })
  },
  forPart: (finish, original) =>
    finish?.kind === 'replace'
      ? materials.forSurface(finish.use)
      : (original ?? materials.forSurface({ materialId: '' })),
  withShade: (material) => {
    const dark = material.clone()
    dark.vertexColors = true
    return dark
  },
  FinishEditor: () => null,
}
moduleContext.provide('materials', materials)
catalogue.setup(moduleContext)

const typeId = new URLSearchParams(location.search).get('type') ?? ''
const type = registries.itemTypes.get(typeId)
if (!type) throw new Error(`Unknown type "${typeId}"`)
const item = service('catalogue').createItem(typeId)
const { x, y, z } = { x: toMetres(type.size.x), y: toMetres(type.size.y), z: toMetres(type.size.z) }

function Scene() {
  const group = useRef<Group>(null)
  const { camera, scene, gl } = useThree()
  useEffect(() => {
    const view = camera as PerspectiveCamera
    const flat = type?.mount === 'wall'
    const radius = Math.hypot(x, y, z) / 2
    view.fov = 20
    view.position.set(flat ? 0.25 : 0.75, flat ? 0.1 : 0.55, 1).setLength(radius * 5.9)
    view.position.y += y / 2
    view.near = radius
    view.far = radius * 12
    view.lookAt(0, y / 2, 0)
    view.updateProjectionMatrix()
    // Models arrive later.
    const timer = setInterval(() => {
      let meshes = 0
      group.current?.traverse((object) => {
        if (object instanceof Mesh) meshes++
      })
      if (!meshes) return
      clearInterval(timer)
      gl.render(scene, camera)
      document.body.dataset.picture = gl.domElement.toDataURL('image/webp', 0.85)
    }, 300)
    return () => clearInterval(timer)
  }, [camera, scene, gl])
  return <group ref={group}>{type && <type.Model item={item} selected={false} />}</group>
}

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <div style={{ width: 160, height: 160 }}>
      <Canvas flat gl={{ alpha: true, preserveDrawingBuffer: true }}>
        <hemisphereLight args={['#ffffff', '#d9cdbd', 2.2]} />
        <directionalLight position={[2, 3, 2.5]} intensity={1.8} />
        <Scene />
      </Canvas>
    </div>,
  )
}
