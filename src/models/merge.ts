/** Fewer, larger meshes look the same and are drawn much faster. */
import {
  BufferAttribute,
  type BufferGeometry,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Meshes that share a shape are stored once. Above this it is better to keep it that way. */
const MOST_VERTICES = 100_000

/** Only plain meshes whose numbers can be moved without losing precision or order. */
function plain(object: Object3D): object is Mesh<BufferGeometry, Material> {
  if (!(object instanceof Mesh) || object.children.length) return false
  if ('isSkinnedMesh' in object || 'isInstancedMesh' in object || !object.visible) return false
  const { geometry, material, matrixWorld } = object
  if (Array.isArray(material) || material.transparent || matrixWorld.determinant() <= 0)
    return false
  if (Object.keys(geometry.morphAttributes).length) return false
  return Object.values(geometry.attributes).every(
    (attribute) => attribute instanceof BufferAttribute && attribute.array instanceof Float32Array,
  )
}

const kind = ({ geometry, material }: Mesh<BufferGeometry, Material>) =>
  [
    material.uuid,
    !!geometry.index,
    ...Object.entries(geometry.attributes)
      .map(([name, { itemSize }]) => `${name}${itemSize}`)
      .sort(),
  ].join()

/** Joins the meshes of a model that have the same material. Their places become part of the shape. */
export function joinMeshes(scene: Object3D) {
  scene.updateMatrixWorld(true)
  const groups = new Map<string, Mesh<BufferGeometry, Material>[]>()
  scene.traverse((object) => {
    if (!plain(object)) return
    const key = kind(object)
    const group = groups.get(key)
    if (group) group.push(object)
    else groups.set(key, [object])
  })
  const toScene = new Matrix4().copy(scene.matrixWorld).invert()
  for (const meshes of groups.values()) {
    const [first] = meshes
    const vertices = meshes.reduce(
      (sum, mesh) => sum + (mesh.geometry.attributes.position?.count ?? 0),
      0,
    )
    if (!first || meshes.length < 2 || vertices > MOST_VERTICES) continue
    const moved = meshes.map(({ geometry, matrixWorld }) =>
      geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(toScene, matrixWorld)),
    )
    const geometry = mergeGeometries(moved)
    if (!geometry) continue
    for (const mesh of meshes) mesh.removeFromParent()
    scene.add(new Mesh(geometry, first.material))
  }
}
