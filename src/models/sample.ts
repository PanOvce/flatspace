export function sample(extra: object = {}) {
  const positions = new Float32Array([1, 2, 3, 3, 2, 3, 1, 3, 3.5])
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ name: 'Oak' }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [1, 2, 3],
        max: [3, 3, 3.5],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36 }],
    ...extra,
  })
  const bytes = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4))
  return new Blob([
    new Uint32Array([0x46546c67, 2, 64 + bytes.length, bytes.length, 0x4e4f534a]),
    bytes,
    new Uint32Array([36, 0x004e4942]),
    positions,
  ])
}
