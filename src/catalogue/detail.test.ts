import { Box3, type BufferAttribute } from 'three'
import { expect, it } from 'vitest'
import { assemble, panel, piping, stuffed } from './detail'
import { furniture } from './furniture'

const boxOf = (shape: { getAttribute(name: string): unknown }) =>
  new Box3().setFromBufferAttribute(shape.getAttribute('position') as BufferAttribute)
/** Brightness of the points for which `wanted` is true, on average. */
function brightness(
  shape: ReturnType<typeof assemble>[string],
  wanted: (x: number, y: number, z: number, ny: number) => boolean,
) {
  const at = shape.getAttribute('position')
  const normal = shape.getAttribute('normal')
  const colour = shape.getAttribute('color')
  const found: number[] = []
  for (let i = 0; i < at.count; i++) {
    if (wanted(at.getX(i), at.getY(i), at.getZ(i), normal.getY(i))) found.push(colour.getX(i))
  }
  return found.reduce((a, b) => a + b, 0) / found.length
}

it('cushions are exactly as large as asked for, whatever fills them', () => {
  for (const lean of [0, 0.2]) {
    const { shape } = stuffed(0.8, 0.18, 0.7, [1, 0.3, -2], {
      round: 0.05,
      bulge: [0.01, 0.04, 0.02],
      folds: 0.01,
      lean,
    })
    const { min, max } = boxOf(shape)
    const values = [...min, ...max]
    ;[0.6, 0.3, -2.35, 1.4, 0.48, -1.65].forEach((value, i) => {
      expect(values[i]).toBeCloseTo(value, 5)
    })
  }
})

it('the cord in a seam stays inside its rectangle', () => {
  const { min, max } = boxOf(piping(0.8, 0.6, [0, 0, 0], 0.04, 0.003).shape)
  expect(max.x).toBeLessThanOrEqual(0.4031)
  expect(max.z).toBeLessThanOrEqual(0.3031)
  expect(min.z).toBeGreaterThanOrEqual(-0.3031)
})

it('narrow gaps are dark, and free sides are not', () => {
  const { a } = assemble({
    a: [panel(0.4, 0.2, 0.02, [0, 0, 0])],
    b: [panel(0.4, 0.2, 0.02, [0, 0.204, 0])],
  })
  expect(brightness(a!, (_, y, __, ny) => ny > 0.99 && y > 0.19)).toBeLessThan(0.7)
  expect(brightness(a!, (_, __, ___, ny) => ny < -0.99)).toBeCloseTo(1)
})

it('a wider sofa gets more cushions, not wider ones', () => {
  const sofa = furniture.find(({ id }) => id === 'catalogue.sofa')!
  const count = (x: number) =>
    sofa.build({ x, y: 0.82, z: 0.9 }, {}).body!.getAttribute('position').count
  expect(count(3)).toBeGreaterThan(count(2.1))
  expect(count(2.2)).toBe(count(2.1))
})

it('the mattress never shows through the duvet', () => {
  const bed = furniture.find(({ id }) => id === 'catalogue.bed')!
  for (const [x, y] of [
    [1.6, 0.9],
    [0.9, 0.6],
    [2, 1.2],
    [0.8, 0.3],
  ] as const) {
    const { bedding, sheet } = bed.build({ x, y, z: 2.1 }, {})
    // Of what faces up, away from the edges and from the part that is turned back.
    const tops = (shape: NonNullable<typeof bedding>, pick: 'min' | 'max') => {
      const at = shape.getAttribute('position')
      const normal = shape.getAttribute('normal')
      const found: number[] = []
      for (let i = 0; i < at.count; i++) {
        const inside = Math.abs(at.getX(i)) < x / 2 - 0.1 && at.getZ(i) > 0.1 && at.getZ(i) < 0.9
        if (inside && normal.getY(i) > 0.8) found.push(at.getY(i))
      }
      return Math[pick](...found)
    }
    expect(tops(bedding!, 'min')).toBeGreaterThan(tops(sheet!, 'max'))
  }
})
