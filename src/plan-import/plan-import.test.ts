import { samples } from '@fixtures'
import { describe, expect, it } from 'vitest'
import type { Point } from '@/contracts'
import { activeLevel, emptyLevel } from '@/core'
import { fileType, imageSize, type PlanFileError, readPlanFile } from './file-type'
import { parseAngle, parseLength } from './lengths'
import {
  cropBetween,
  gripAt,
  MAX_SIDE,
  mmPerPixel,
  moved,
  type Preparation,
  resized,
  result,
  straightening,
  untouched,
} from './preparation'
import { apply, combine, distance, invert, placed } from './transform'
import {
  changedAround,
  middleOfFlat,
  newUnderlay,
  pixelToPlan,
  planToPixel,
  tidyAngle,
  type Underlay,
} from './underlay'

const near = (a: Point, b: Point, digits = 6) => {
  expect(a.x).toBeCloseTo(b.x, digits)
  expect(a.y).toBeCloseTo(b.y, digits)
}
const SIZE = { width: 1000, height: 600 }
const prepared = (change: Partial<Preparation> = {}): Preparation => ({
  ...untouched(SIZE),
  ...change,
})

describe('transforms', () => {
  it('turn counter-clockwise on the screen', () => {
    near(apply(placed({ x: 0, y: 0 }, 90), { x: 1, y: 0 }), { x: 0, y: -1 })
  })
  it('can be undone', () => {
    const matrix = placed({ x: 30, y: -70 }, 33, 2.5)
    near(apply(combine(invert(matrix), matrix), { x: 12, y: 34 }), { x: 12, y: 34 })
  })
})

describe('cropping and turning', () => {
  it('leaves an untouched picture as it is', () => {
    const { width, height, matrix, scale } = result(prepared())
    expect([width, height, scale]).toEqual([1000, 600, 1])
    near(apply(matrix, { x: 10, y: 20 }), { x: 10, y: 20 })
  })
  it('starts at the corner of the crop', () => {
    const { width, height, matrix } = result(
      prepared({ crop: { x: 100, y: 50, width: 400, height: 300 } }),
    )
    expect([width, height]).toEqual([400, 300])
    near(apply(matrix, { x: 100, y: 50 }), { x: 0, y: 0 })
  })
  it('turns by quarters without white edges', () => {
    const { width, height, matrix } = result(prepared({ quarters: 1 }))
    expect([width, height]).toEqual([600, 1000])
    // Counter-clockwise, the top right corner becomes the top left one.
    near(apply(matrix, { x: 1000, y: 0 }), { x: 0, y: 0 })
  })
  it('keeps every corner inside after a small turn, and distances as they were', () => {
    const turned = result(prepared({ angle: 7.3, quarters: 3 }))
    const corners = [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
      { x: 1000, y: 600 },
      { x: 0, y: 600 },
    ].map((corner) => apply(turned.matrix, corner))
    for (const { x, y } of corners) {
      expect(x).toBeGreaterThan(-1)
      expect(y).toBeGreaterThan(-1)
      expect(x).toBeLessThan(turned.width + 1)
      expect(y).toBeLessThan(turned.height + 1)
    }
    expect(distance(corners[0]!, corners[1]!)).toBeCloseTo(1000)
  })
  it('makes a drawn line level or upright', () => {
    for (const slope of [-170, -100, -44, -3, 0, 12, 46, 89, 91, 178]) {
      const a = { x: 100, y: 100 }
      const b = {
        x: 100 + 500 * Math.cos((slope * Math.PI) / 180),
        y: 100 + 500 * Math.sin((slope * Math.PI) / 180),
      }
      const angle = straightening(a, b)
      expect(Math.abs(angle)).toBeLessThanOrEqual(45)
      const { matrix } = result(prepared({ angle }))
      const [p, q] = [apply(matrix, a), apply(matrix, b)]
      expect(Math.min(Math.abs(p.x - q.x), Math.abs(p.y - q.y))).toBeLessThan(0.05)
    }
  })
  it('draws, resizes and moves the crop within the picture', () => {
    const crop = cropBetween({ x: 700.4, y: 500 }, { x: 200, y: -40 }, SIZE)!
    expect(crop).toEqual({ x: 200, y: 0, width: 500, height: 500 })
    expect(cropBetween({ x: 5, y: 5 }, { x: 8, y: 400 }, SIZE)).toBeUndefined()
    expect(gripAt(crop, { x: 203, y: 250 }, 5)).toEqual({ x: -1, y: 0 })
    expect(gripAt(crop, { x: 702, y: 502 }, 5)).toEqual({ x: 1, y: 1 })
    expect(gripAt(crop, { x: 400, y: 250 }, 5)).toBeUndefined()
    expect(gripAt(crop, { x: 203, y: 590 }, 5)).toBeUndefined()
    expect(resized(crop, { x: -1, y: 0 }, { x: 9999, y: 9 }, SIZE)).toMatchObject({
      x: 684,
      width: 16,
      height: 500,
    })
    expect(moved(crop, { x: 9999, y: -5 }, SIZE)).toEqual({ ...crop, x: 500 })
  })
})

describe('the scale', () => {
  const points = [
    { x: 100, y: 100 },
    { x: 500, y: 100 },
  ]
  it('comes from two points and a distance', () => {
    expect(mmPerPixel(prepared({ points, length: 4125 }))).toBeCloseTo(4125 / 400)
    expect(mmPerPixel(prepared({ points }))).toBeUndefined()
    expect(mmPerPixel(prepared({ points: points.slice(1), length: 1000 }))).toBeUndefined()
    const same = [points[0]!, { x: 102, y: 100 }]
    expect(mmPerPixel(prepared({ points: same, length: 1000 }))).toBeUndefined()
  })
  it('stays right when a turned picture has to be made smaller', () => {
    const preparation: Preparation = {
      ...untouched({ width: MAX_SIDE, height: MAX_SIDE }),
      angle: 45,
      points,
      length: 4000,
    }
    const { width, height, scale, matrix } = result(preparation)
    expect(Math.max(width, height)).toBe(MAX_SIDE)
    expect(scale).toBeLessThan(1)
    const [a, b] = points.map((point) => apply(matrix, point))
    expect(distance(a!, b!) * mmPerPixel(preparation)!).toBeCloseTo(4000)
  })
  it('is typed in centimetres with a comma or a point', () => {
    expect(parseLength('412,5')).toBe(4125)
    expect(parseLength(' 412.5 cm')).toBe(4125)
    expect(parseLength('4,125 m')).toBe(4125)
    for (const text of ['', '0', '-3', '1,2,3', 'abc', '1e9']) {
      expect(parseLength(text)).toBeUndefined()
    }
    expect(parseAngle('-2,5°')).toBe(-2.5)
    expect(parseAngle('2 5')).toBeUndefined()
  })
})

describe('the picture on the plan', () => {
  const underlay: Underlay = {
    assetId: 'a',
    mmPerPixel: 10,
    rotation: 90,
    offset: { x: 500, y: 700 },
  }
  it('has its top left pixel at the offset and turns counter-clockwise around it', () => {
    near(apply(pixelToPlan(underlay), { x: 0, y: 0 }), { x: 500, y: 700 })
    near(apply(pixelToPlan(underlay), { x: 100, y: 0 }), { x: 500, y: -300 })
  })
  it('converts in both directions', () => {
    const turned = { ...underlay, rotation: 33.3 }
    const pixel = { x: 123, y: 456 }
    near(apply(planToPixel(turned), apply(pixelToPlan(turned), pixel)), pixel)
  })
  it('brings a known distance from the loaded picture to the plan', () => {
    const a = { x: 210, y: 180 }
    const b = { x: 600, y: 400 }
    const preparation = prepared({
      crop: { x: 150, y: 100, width: 600, height: 400 },
      quarters: 1,
      angle: -4.2,
      points: [a, b],
      length: 5200,
    })
    const finished = result(preparation)
    const placedAt = newUnderlay('a', finished, mmPerPixel(preparation)!, emptyLevel())
    const all = combine(pixelToPlan(placedAt), finished.matrix)
    expect(distance(apply(all, a), apply(all, b))).toBeCloseTo(5200)
    near(apply(invert(all), apply(all, a)), a)
  })
  it('keeps one pixel in place when it is turned or scaled', () => {
    const pixel = { x: 300, y: 200 }
    const before = apply(pixelToPlan(underlay), pixel)
    const after = changedAround(underlay, pixel, { rotation: 200.123, mmPerPixel: 3 })
    near(apply(pixelToPlan(after), pixel), before)
    expect(after).toMatchObject({ assetId: 'a', rotation: -159.88, mmPerPixel: 3 })
    expect([tidyAngle(180), tidyAngle(-180), tidyAngle(360), tidyAngle(-90)]).toEqual([
      180, 180, 0, -90,
    ])
  })
  it('goes to the middle of every sample flat, and of the view when nothing is drawn', () => {
    const levels = Object.values(samples).map((sample) => activeLevel(sample()))
    for (const level of [emptyLevel(), ...levels]) {
      const middle = middleOfFlat(level)
      const placedAt = newUnderlay('a', { width: 800, height: 600 }, 12, level)
      near(apply(pixelToPlan(placedAt), { x: 400, y: 300 }), middle)
    }
    expect(middleOfFlat(emptyLevel())).toEqual({ x: 4000, y: 3000 })
  })
})

describe('files', () => {
  const bytes = (...parts: (string | number[])[]) =>
    new Uint8Array(
      parts.flatMap((part) =>
        typeof part === 'string' ? Array.from(part, (c) => c.charCodeAt(0)) : part,
      ),
    )
  const png = (width: number, height: number) => {
    const file = bytes('\x89PNG\r\n\x1a\n', [0, 0, 0, 13], 'IHDR', Array(8).fill(0))
    new DataView(file.buffer).setUint32(16, width)
    new DataView(file.buffer).setUint32(20, height)
    return file
  }
  const problem = (file: BlobPart) =>
    readPlanFile(new Blob([file])).then(
      () => 'none',
      (error: PlanFileError) => error.problem,
    )

  it('are recognised by what they contain', () => {
    expect(fileType(png(1, 1))).toBe('png')
    expect(fileType(bytes('\n\n%PDF-1.7'))).toBe('pdf')
    expect(fileType(bytes([0xff, 0xd8, 0xff]))).toBe('jpeg')
    expect(fileType(bytes('RIFF', [0, 0, 0, 0], 'WEBP'))).toBe('webp')
    expect(fileType(bytes('<svg onload="alert(1)">'))).toBeUndefined()
    expect(fileType(bytes('GIF89a'))).toBeUndefined()
  })
  it('state their size', () => {
    expect(imageSize(png(640, 480))).toEqual({ width: 640, height: 480 })
    const jpeg = bytes([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2], [0xff, 0xc2, 0, 11, 8, 1, 0, 2, 0, 1])
    expect(imageSize(jpeg)).toEqual({ width: 512, height: 256 })
    const vp8x = bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8X', [10, 0, 0, 0, 0, 0, 0, 0])
    expect(imageSize(new Uint8Array([...vp8x, 0xff, 1, 0, 0x2b, 1, 0]))).toEqual({
      width: 512,
      height: 300,
    })
    const vp8l = bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8L', [0, 0, 0, 0, 0x2f])
    // 14 bits for each side, less one: 512 x 300.
    const sides = 511 | (299 << 14)
    const packed = [0, 8, 16, 24].map((shift) => (sides >> shift) & 255)
    expect(imageSize(new Uint8Array([...vp8l, ...packed, 0, 0, 0, 0, 0]))).toEqual({
      width: 512,
      height: 300,
    })
  })
  it('are refused when they can not be a plan', async () => {
    expect(await problem('')).toBe('empty')
    expect(await problem('hello')).toBe('unsupported')
    expect(await problem(png(100_000, 100_000))).toBe('tooManyPixels')
    expect(await problem(png(0, 5))).toBe('damaged')
    expect(await problem(bytes([0xff, 0xd8, 0xff]))).toBe('damaged')
    expect(await problem(png(4000, 3000))).toBe('none')
  })
  it('never make reading a broken header fail or hang', () => {
    for (let i = 0; i < 2000; i++) {
      const noise = Uint8Array.from({ length: i % 60 }, (_, at) => (i * 31 + at * at * 7) % 256)
      noise.set([0xff, 0xd8, 0xff].slice(0, noise.length))
      expect(() => imageSize(noise)).not.toThrow()
    }
  })
})
