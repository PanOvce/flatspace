/** Loads the ready-made models when the first one is shown, and keeps what was loaded. */
import type { BufferGeometry, Mesh, MeshStandardMaterial } from 'three'

export type ModelPart = { id: string; geometry: BufferGeometry; material: MeshStandardMaterial }
type Entry = { promise: Promise<ModelPart[]>; parts?: ModelPart[]; users: number }

const entries = new Map<string, Entry>()

async function load(file: string): Promise<ModelPart[]> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  // Relative to the page, because the site can be in a subfolder.
  const { scene } = await new GLTFLoader().loadAsync(`assets/catalogue/${file}`)
  const parts: ModelPart[] = []
  scene.traverse((object) => {
    const { isMesh, geometry, material } = object as Mesh<BufferGeometry, MeshStandardMaterial>
    if (isMesh) parts.push({ id: material.name, geometry, material })
  })
  return parts
}

function entryOf(file: string): Entry {
  const found = entries.get(file)
  if (found) return found
  const entry: Entry = { promise: load(file), users: 0 }
  entries.set(file, entry)
  entry.promise.then(
    (parts) => {
      entry.parts = parts
    },
    // The next item tries again.
    () => entries.delete(file),
  )
  return entry
}

export const loadedModel = (file: string) => entries.get(file)?.parts

/** Calls back when the model is there. Returns a function to call when it isn't used any more. */
export function requestModel(
  file: string,
  done: (parts: ModelPart[]) => void,
  failed: (error: unknown) => void,
): () => void {
  const entry = entryOf(file)
  let wanted = true
  entry.users++
  entry.promise.then(
    (parts) => wanted && done(parts),
    (error) => wanted && failed(error),
  )
  return () => {
    wanted = false
    entry.users--
    if (entry.users > 0) return
    // Frees the graphics memory. three.js uploads the parts again if they are needed later.
    for (const { geometry, material } of entry.parts ?? []) {
      geometry.dispose()
      material.dispose()
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose()
    }
  }
}
