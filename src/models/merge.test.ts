import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { joinMeshes } from './merge'

const oak = new MeshStandardMaterial({ name: 'Oak' })
const glass = new MeshStandardMaterial({ name: 'Glass', transparent: true })
const box = (material = oak, x = 0) => {
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), material)
  mesh.position.x = x
  return mesh
}
const meshes = (root: Group) => {
  const found: Mesh[] = []
  root.traverse((object) => object instanceof Mesh && found.push(object))
  return found
}

it('joins the meshes of one material and keeps their places', () => {
  const turned = new Group()
  turned.rotation.y = 0.5
  turned.add(box(oak, 2))
  const scene = new Group().add(box(), box(oak, 5), turned)
  const before = new Box3().setFromObject(scene, true)
  joinMeshes(scene)
  expect(meshes(scene)).toHaveLength(1)
  expect(meshes(scene)[0]?.material).toBe(oak)
  const after = new Box3().setFromObject(scene, true)
  expect(after.min.distanceTo(before.min)).toBeLessThan(1e-5)
  expect(after.getSize(new Vector3()).distanceTo(before.getSize(new Vector3()))).toBeLessThan(1e-5)
})

it('leaves alone what would look different', () => {
  const mirrored = box()
  mirrored.scale.x = -1
  const scene = new Group().add(box(), mirrored, box(glass), box(glass))
  joinMeshes(scene)
  expect(meshes(scene)).toHaveLength(4)
})
