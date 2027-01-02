/**
 * What the graphics card holds for the 3D view. Materials and many shapes are shared with the rest of
 * the app and outlive the view. three.js listens to each of them, which would keep every closed view
 * and its canvas in memory.
 */
import {
  type BufferGeometry,
  type Material,
  type Mesh,
  type Object3D,
  type SkinnedMesh,
  Texture,
} from 'three'

type Resource = BufferGeometry | Material | Texture

export class Used {
  private known = new Map<Resource, number>()
  private forget = ({ target }: { target: Resource }) => {
    this.known.delete(target)
    ;(target as Material).removeEventListener('dispose', this.forget)
  }

  /** Returns whether this is new, or changed since the last time. */
  private note(resource: Resource, version = 0) {
    const before = this.known.get(resource)
    if (before === undefined) {
      ;(resource as Material).addEventListener('dispose', this.forget)
    }
    this.known.set(resource, version)
    return before !== version
  }

  /** Remembers everything that a drawn scene uses. */
  add(scene: Object3D) {
    scene.traverseVisible((object) => {
      const { geometry, material, skeleton } = object as Partial<Mesh> & Partial<SkinnedMesh>
      if (geometry) this.note(geometry)
      if (skeleton?.boneTexture) this.note(skeleton.boneTexture)
      for (const one of [material ?? []].flat()) {
        // Our textures get a new picture once the sharp version is ready.
        const { map } = one as Material & { map?: Texture | null }
        const known = !map || this.known.has(map)
        if (!this.note(one, one.version) && known) continue
        for (const value of Object.values(one)) if (value instanceof Texture) this.note(value)
      }
    })
  }

  get size() {
    return this.known.size
  }

  /** Frees the graphics memory. three.js uploads what is still needed again in the next view. */
  release() {
    for (const resource of [...this.known.keys()]) resource.dispose()
  }
}
