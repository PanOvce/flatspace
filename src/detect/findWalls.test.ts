import { expect, it } from 'vitest'
import { findWalls } from './findWalls'
import { detectWalls } from './module'

function drawing(width = 240, height = 180) {
  const data = new Uint8ClampedArray(width * height * 4)
  function rect(x: number, y: number, w: number, h: number, grey = 0) {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const p = 4 * (j * width + i)
        data[p] = data[p + 1] = data[p + 2] = grey
        data[p + 3] = 255
      }
    }
  }
  return { rect, image: { width, height, data, colorSpace: 'srgb' } as ImageData }
}

it('joins corners and a thinner partition at exact centres on transparent paper', () => {
  const { rect, image } = drawing()
  rect(0, 0, 240, 8)
  rect(0, 172, 240, 8)
  rect(0, 0, 8, 180)
  rect(232, 0, 8, 180)
  rect(100, 8, 5, 164)
  const walls = findWalls(image)
  expect(walls.map(({ from, to, thickness }) => [from.x, from.y, to.x, to.y, thickness])).toEqual([
    [4, 4, 236, 4, 8],
    [4, 176, 236, 176, 8],
    [4, 4, 4, 176, 8],
    [102.5, 4, 102.5, 176, 5],
    [236, 4, 236, 176, 8],
  ])
  for (const wall of walls) expect(wall.confidence).toBeGreaterThan(0.7)
})

it('preserves a doorway through grey noise, a scratch, labels and dimension lines', () => {
  const { rect, image } = drawing()
  rect(0, 0, 240, 180, 236)
  rect(10, 40, 220, 6, 78)
  rect(90, 40, 28, 6, 255)
  rect(55, 40, 1, 6, 245)
  rect(20, 15, 200, 1)
  for (let i = 0; i < 8; i++) rect(30 + 9 * i, 80, 4, 7)
  for (let i = 0; i < 250; i++) rect((i * 37) % 240, (i * 71) % 180, 1, 1, 110)
  const walls = findWalls(image)
  expect(walls).toHaveLength(2)
  expect(walls[0]).toMatchObject({ from: { x: 10, y: 43 }, to: { x: 90, y: 43 }, thickness: 6 })
  expect(walls[1]).toMatchObject({ from: { x: 118, y: 43 }, to: { x: 230, y: 43 }, thickness: 6 })
})

it('ignores blank paper, solid fills and diagonal strokes', () => {
  const { rect, image } = drawing()
  expect(findWalls(image)).toEqual([])
  for (let i = 0; i < 170; i++) rect(i, i, 7, 1)
  expect(findWalls(image)).toEqual([])
  rect(0, 0, 240, 180)
  expect(findWalls(image)).toEqual([])
})

it('rejects prior cancellation before allocating a worker', async () => {
  await expect(detectWalls(drawing().image, AbortSignal.abort())).rejects.toMatchObject({
    name: 'AbortError',
  })
})

it('scans a maximum-size import', () => {
  const { rect, image } = drawing(4096, 4096)
  for (let i = 0; i < 4096; i += 512) {
    rect(i, 0, 24, 4096)
    rect(0, i, 4096, 24)
  }
  expect(findWalls(image)).toHaveLength(16)
})
