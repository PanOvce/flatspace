import { MeshStandardMaterial, Texture, Vector2 } from 'three'
import { expect, test } from 'vitest'
import { registries } from '@/core'
import { CATEGORIES, definitions, looks } from './library'
import en from './locales/en.json'
import { DULL, render } from './patterns'
import { forPart, forSurface, withShade } from './three-materials'

for (const definition of definitions) registries.materials.add(definition)

test('each category has labelled finishes and repeatable colour and normal pixels', () => {
  expect(new Set(definitions.map((d) => d.category))).toEqual(new Set(CATEGORIES))
  for (const d of definitions) {
    expect(en.library).toHaveProperty(d.id.split('.')[1] as string)
    const pattern = looks.get(d.id)?.pattern
    if (!pattern) continue
    const pixels = render(pattern, 16, 16, d.tileSize)
    expect(pixels.gain.every(Number.isFinite)).toBe(true)
    expect(pixels).toEqual(render(pattern, 16, 16, d.tileSize))
  }
})
test('real dimensions, offset and rotation apply to both maps without affecting other uses', () => {
  const use = {
    materialId: 'materials.oak',
    tileSize: 500,
    rotation: 90,
    offset: { x: 100, y: -200 },
    glossiness: 0.75,
  }
  const wood = forSurface(use) as MeshStandardMaterial
  expect(forSurface({ ...use })).toBe(wood)
  expect(wood.roughness).toBe(0.25)
  for (const texture of [wood.map, wood.normalMap]) {
    if (!texture) throw Error('Missing map')
    const uv = new Vector2(-0.15, 0.3).applyMatrix3(texture.matrix)
    expect(uv.x).toBeCloseTo(1)
    expect(uv.y).toBeCloseTo(1)
  }
  const other = forSurface({ ...use, rotation: 0 }) as MeshStandardMaterial
  expect(other.map?.matrix).not.toEqual(wood.map?.matrix)
  expect(other.map?.source).toBe(wood.map?.source)
})
test('tint multiplies original colour and preserves its map, replacement ignores original', () => {
  const original = new MeshStandardMaterial({ color: '#808080', map: new Texture() })
  const tinted = forPart({ kind: 'tint', color: '#ff0000' }, original) as MeshStandardMaterial
  expect(tinted.color.getHexString()).toBe('800000')
  expect(tinted.map).toBe(original.map)
  expect(original.color.getHexString()).toBe('808080')
  expect(forPart(undefined, original)).toBe(original)
  const glass = forPart({ kind: 'replace', use: { materialId: 'materials.clearGlass' } }, original)
  expect(glass.transparent).toBe(true)
  expect(glass.opacity).toBeLessThan(1)
})

test('the shaded version of a material is shared and goes when its material goes', () => {
  const plain = forSurface({ materialId: 'materials.oak', tint: '#123456' })
  const dark = withShade(plain) as MeshStandardMaterial
  expect(withShade(plain)).toBe(dark)
  expect(dark.vertexColors).toBe(true)
  expect((plain as MeshStandardMaterial).vertexColors).toBe(false)
  expect(dark.map).toBe((plain as MeshStandardMaterial).map)
  plain.dispose()
  expect(withShade(plain)).not.toBe(dark)
})

test('a sharper version has the same colours, and holes are darker than the surface', () => {
  const pattern = looks.get('materials.concrete')?.pattern
  if (!pattern) throw Error('Missing pattern')
  const soft = render(pattern, 128, 128, 2000)
  const sharp = render(pattern, 512, 512, 2000, soft.peak)
  for (const c of [0, 1, 2] as const) {
    expect((sharp.gain[c] as number) / (soft.gain[c] as number)).toBeCloseTo(1, 1)
  }
  const mean = { hole: [0, 0], flat: [0, 0] } as Record<'hole' | 'flat', [number, number]>
  for (let i = 0; i < 512 * 512; i++) {
    const at = mean[(sharp.rough?.[i * 2 + 1] as number) > 200 ? 'hole' : 'flat']
    at[0] += sharp.color[i * 4] as number
    at[1]++
  }
  expect(mean.hole[1]).toBeGreaterThan(100)
  expect(mean.hole[0] / mean.hole[1]).toBeLessThan((mean.flat[0] / mean.flat[1]) * 0.85)
})

test('the chosen shine stays where a surface with joints or holes is not dull', () => {
  const tile = forSurface({ materialId: 'materials.whiteTile', glossiness: 0.9 })
  const { roughness, roughnessMap } = tile as MeshStandardMaterial
  expect(roughnessMap).toBeTruthy()
  expect(roughness / DULL).toBeCloseTo(0.1)
})
