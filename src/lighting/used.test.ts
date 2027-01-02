import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three'
import { expect, it, vi } from 'vitest'
import { Used } from './used'

it('frees everything a closed view used, and holds nothing that is gone already', () => {
  const material = new MeshStandardMaterial()
  const geometry = new BoxGeometry()
  const scene = new Group().add(new Mesh(geometry, material), new Mesh(geometry, [material]))
  const used = new Used()
  used.add(scene)
  used.add(scene)
  expect(used.size).toBe(2)

  // A photo that was loaded later.
  const map = new Texture()
  material.map = map
  material.needsUpdate = true
  used.add(scene)
  expect(used.size).toBe(3)

  geometry.dispose()
  expect(used.size).toBe(2)
  const freed = vi.fn()
  for (const resource of [material, map]) resource.addEventListener('dispose', freed)
  used.release()
  expect(freed).toHaveBeenCalledTimes(2)
  expect(used.size).toBe(0)
})
