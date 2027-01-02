import { existsSync, readFileSync } from 'node:fs'
import { Box3, type BufferGeometry, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { createTranslations, loadModules } from '@/app/load-modules'
import { toMetres, type Vec3 } from '@/contracts'
import { registries, service } from '@/core'
import { accessories } from './accessories'
import { bathroom } from './bathroom'
import { furniture } from './furniture'
import { kitchen } from './kitchen'
import { living } from './living'
import { formatNumber, parseNumber } from './numbers'
import { optionValues } from './options'
import { readyMade } from './ready-made'
import { boundsOf } from './shapes'
import { itemTypes, starterTypes, thumbnailOf } from './starter-set'
import type { GeneratedType, OptionValues } from './starter-type'

const generated = [...furniture, ...living, ...bathroom, ...kitchen, ...accessories]
const metres = ({ x, y, z }: Vec3): Vec3 => ({ x: toMetres(x), y: toMetres(y), z: toMetres(z) })
const defaults = (type: GeneratedType) =>
  optionValues(type.options, { source: { kind: 'catalogue', typeId: type.id } })
const triangles = (shapes: Record<string, BufferGeometry>) =>
  Object.values(shapes).reduce((sum, shape) => sum + shape.getAttribute('position').count / 3, 0)
const expectBounds = ({ min, max }: Box3, { x, y, z }: Vec3, digits = 5) => {
  const expected = [-x / 2, 0, -z / 2, x / 2, y, z / 2]
  ;[...min, ...max].forEach((value, i) => {
    expect(value).toBeCloseTo(expected[i]!, digits)
  })
}
/** Smallest and largest setting of every option. */
const extremes = (type: GeneratedType): OptionValues[] =>
  (['min', 'max'] as const).map((end) =>
    Object.fromEntries(
      (type.options ?? []).map((option) => [
        option.id,
        option.kind === 'number' ? option[end] : end === 'max',
      ]),
    ),
  )

beforeAll(loadModules)

describe.each(generated.map((type) => [type.id, type] as const))('%s', (_, type) => {
  it('fills its size, standing at the origin, at every scale', () => {
    for (const [x, y, z] of [
      [1, 1, 1],
      [0.5, 0.5, 0.5],
      [2, 1.3, 1],
      [1, 0.4, 2],
      [0.35, 2, 0.4],
    ] as const) {
      const size = metres({ x: type.size.x * x, y: type.size.y * y, z: type.size.z * z })
      for (const options of [defaults(type), ...extremes(type)]) {
        const shapes = type.build(size, options)
        // Basins, taps and hobs reach beyond the worktop they belong to.
        const bounds = boundsOf(shapes.stone ? { stone: shapes.stone } : shapes)
        // A filler ends where the fronts beside it do, not at their handles.
        if (type.id === 'kitchen.filler') {
          expect(size.z / 2 - bounds.max.z).toBeLessThan(0.03)
          bounds.max.z = size.z / 2
        }
        expectBounds(bounds, size)
      }
    }
  })

  it('has real-size texture coordinates and no broken triangles', () => {
    for (const shape of Object.values(type.build(metres(type.size), defaults(type)))) {
      const position = shape.getAttribute('position')
      const uv = shape.getAttribute('uv')
      expect(uv.count).toBe(position.count)
      expect([...position.array, ...uv.array, ...shape.getAttribute('normal').array]).not.toContain(
        Number.NaN,
      )
      if (shape.userData.keepUv) continue
      // No edge is longer on the texture than in space.
      const [a, b] = [new Vector3(), new Vector3()]
      for (let i = 0; i < position.count; i += 3) {
        const edge = a
          .fromBufferAttribute(position, i)
          .distanceTo(b.fromBufferAttribute(position, i + 1))
        const onTexture = Math.hypot(uv.getX(i) - uv.getX(i + 1), uv.getY(i) - uv.getY(i + 1))
        expect(onTexture).toBeLessThanOrEqual(edge + 1e-5)
      }
    }
  })

  it('has a shape for every part, looks the same every time, and is light', () => {
    const first = type.build(metres(type.size), defaults(type))
    const second = type.build(metres(type.size), defaults(type))
    expect(Object.keys(first)).toEqual(expect.arrayContaining(type.parts.map(({ id }) => id)))
    for (const [id, shape] of Object.entries(first)) {
      expect(shape.getAttribute('position').array).toEqual(
        second[id]!.getAttribute('position').array,
      )
      expect(
        type.parts.some((part) => part.id === id && part.color) || type.materials?.[id],
      ).toBeTruthy()
    }
    expect(triangles(first)).toBeLessThan(16000)
  })
})

/** The middle of what reaches into the highest tenth: the back of a seat or bed. */
function topMiddle(shapes: Record<string, BufferGeometry>, height: number) {
  const z: number[] = []
  for (const shape of Object.values(shapes)) {
    const position = shape.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > height * 0.9) z.push(position.getZ(i))
    }
  }
  return z.reduce((sum, value) => sum + value, 0) / z.length
}

describe('the front faces +z', () => {
  const build = (id: string) => {
    const type = generated.find((entry) => entry.id === `catalogue.${id}`)!
    return { shapes: type.build(metres(type.size), defaults(type)), size: metres(type.size) }
  }
  it.each(['bed', 'sofa'])('%s has its back at -z', (id) => {
    const { shapes, size } = build(id)
    expect(topMiddle(shapes, size.y)).toBeLessThan(-size.z / 4)
  })
  it.each(['wardrobe', 'chest'])('%s has its handles at +z', (id) => {
    const { shapes, size } = build(id)
    expect(
      new Box3().setFromBufferAttribute(shapes.handles!.getAttribute('position') as never).max.z,
    ).toBeCloseTo(size.z / 2)
  })
  it('the shelf has its back panel at -z', () => {
    const { shapes, size } = build('shelf')
    expect(boundsOf({ back: shapes.back! }).max.z).toBeLessThan(-size.z / 2 + 0.01)
  })
  it.each(['print-mars', 'print-orbit', 'print-dusk'])('%s shows its picture to +z', (id) => {
    const { shapes, size } = build(id)
    expect(shapes.picture!.getAttribute('normal').getZ(0)).toBeCloseTo(1)
    expect(boundsOf({ picture: shapes.picture! }).min.z).toBeCloseTo(size.z / 2)
  })
  it('the lidded box has its label at +z', () => {
    const { shapes, size } = build('lidded-box')
    expect(boundsOf({ label: shapes.label! }).max.z).toBeGreaterThan(size.z * 0.45)
  })
})

describe('details keep their size', () => {
  it('when a table gets larger', () => {
    const table = furniture.find(({ id }) => id === 'catalogue.table')!
    const thickness = ([x, y, z]: [number, number, number]) => {
      const { min, max } = boundsOf({ body: table.build({ x, y, z }, {}).body! })
      return max.y - min.y
    }
    expect(thickness([3, 1.1, 1.5])).toBeCloseTo(thickness([1, 0.5, 0.6]))
  })
})

describe.each(readyMade.map((type) => [type.id, type] as const))('%s', (_, type) => {
  const path = `public/assets/catalogue/${type.file}`
  const data = readFileSync(path)
  const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString())

  it('fills its size, standing at the origin, and is small', () => {
    const bounds = new Box3()
    for (const { attributes } of json.meshes[0].primitives) {
      const { min, max } = json.accessors[attributes.POSITION]
      bounds.union(new Box3(new Vector3(...min), new Vector3(...max)))
    }
    expectBounds(bounds, metres(type.size), 2.9)
    expect(data.length).toBeLessThan(500_000)
  })

  it('has a material for every part, and credits', () => {
    expect(json.materials.map(({ name }: { name: string }) => name).sort()).toEqual(
      type.parts.map(({ id }) => id).sort(),
    )
    expect(readFileSync('public/assets/CREDITS.md', 'utf8')).toContain(`\`${type.file}\``)
  })

  it('has its back at -z, if it is a seat', () => {
    if (!type.id.endsWith('chair')) return
    const start = 28 + data.readUInt32LE(12)
    let sum = 0
    let count = 0
    for (const { attributes } of json.meshes[0].primitives) {
      const accessor = json.accessors[attributes.POSITION]
      const offset = start + json.bufferViews[accessor.bufferView].byteOffset
      for (let i = 0; i < accessor.count; i++) {
        if (data.readFloatLE(offset + i * 12 + 4) < toMetres(type.size.y) * 0.9) continue
        sum += data.readFloatLE(offset + i * 12 + 8)
        count++
      }
    }
    expect(sum / count).toBeLessThan(-0.1)
  })
})

describe('the starter set', () => {
  it('has what the plan lists', () => {
    expect([furniture.length, readyMade.length, accessories.length]).toEqual([7, 4, 11])
    expect([...living, ...bathroom].map(({ id }) => id.slice(10))).toEqual(
      'desk tv floor-lamp curtains toilet washbasin bath shower'.split(' '),
    )
    expect(itemTypes.at(-1)?.id).toBe('catalogue.placeholder')
    for (const { id } of itemTypes) expect(registries.itemTypes.get(id)).toBeDefined()
  })

  it('has texts and thumbnails for everything', () => {
    const { i18n } = createTranslations()
    const keys = itemTypes.flatMap(({ label, category, parts }) => [
      label,
      `catalogue:categories.${category}`,
      ...parts.map((part) => part.label),
    ])
    keys.push(...starterTypes.flatMap(({ options = [] }) => options.map(({ label }) => label)))
    expect(keys.filter((key) => !i18n.exists(key))).toEqual([])
    for (const { id } of itemTypes) expect(existsSync(`public/${thumbnailOf(id)}`)).toBe(true)
  })

  it('makes valid items', () => {
    for (const type of itemTypes) {
      const item = service('catalogue').createItem(type.id)
      expect(item.size).toEqual(type.size)
      for (const part of Object.keys(item.parts)) {
        expect(type.parts.map(({ id }) => id)).toContain(part)
      }
    }
  })

  it('corrects impossible options from files', () => {
    const { options } = furniture.find(({ id }) => id === 'catalogue.shelf')!
    const read = (params: Record<string, number | string>) =>
      optionValues(options, { source: { kind: 'catalogue', typeId: 'catalogue.shelf', params } })
    expect(read({ shelves: 1e9, back: 'yes' })).toEqual({ shelves: 12, back: true })
    expect(read({ shelves: 2.4 })).toEqual({ shelves: 2, back: true })
  })
})

describe('numbers', () => {
  it('are read with a decimal comma or point', () => {
    expect(['12,5', '12.5', ' 1 200 ', '-3', ',5'].map(parseNumber)).toEqual([
      12.5, 12.5, 1200, -3, 0.5,
    ])
    expect(['', 'abc', '1,2,3', '5cm'].map(parseNumber)).toEqual(Array(4).fill(undefined))
  })
  it('are written without needless digits', () => {
    expect([
      formatNumber(12.34, 'cs'),
      formatNumber(1200, 'en'),
      formatNumber(-0.01, 'en'),
    ]).toEqual(['12,3', '1200', '0'])
  })
})
