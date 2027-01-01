/** Cheap numbers that change when the scene looks different, to know what must be drawn again. */
import type { BufferGeometry, Color, Material, Mesh, Object3D, Texture } from 'three'

export type Signature = { shapes: number; look: number }

const join = (hash: number, value: number) => Math.imul(hash ^ (value | 0), 16777619)
/** Keeps a tenth of a millimetre. */
const real = (hash: number, value: number) => join(hash, Math.round(value * 1e4))

type Paint = Material & { color?: Color; map?: Texture | null }

/** `shapes` covers what casts shadows, `look` everything that is drawn. World matrices must be current. */
export function signature(root: Object3D): Signature {
  let shapes = 2166136261
  let look = 2166136261
  root.traverseVisible((object) => {
    const mesh = object as Mesh<BufferGeometry, Paint | Paint[]>
    if (!('geometry' in object) || !mesh.geometry) return
    let here = join(2166136261, object.id)
    here = join(here, mesh.geometry.id)
    const position = mesh.geometry.attributes.position
    here = join(here, position && 'version' in position ? position.version : 0)
    for (const value of object.matrixWorld.elements) here = real(here, value)
    if (object.castShadow) shapes = join(shapes, here)
    for (const material of [mesh.material].flat()) {
      if (!material) continue
      here = join(join(here, material.id), material.version)
      here = real(join(here, material.color?.getHex() ?? 0), material.opacity)
      here = join(here, material.map?.version ?? 0)
    }
    look = join(look, here)
  })
  return { shapes, look }
}
