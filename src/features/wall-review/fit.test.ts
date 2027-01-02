import { samples } from '@fixtures'
import { describe, expect, it } from 'vitest'
import type { Point } from '@/contracts'
import { activeLevel } from '@/core'
import { drawnLines, isDrawn, join } from './fit'

const line = (from: [number, number], to: [number, number], thickness = 140) => ({
  from: { x: from[0], y: from[1] },
  to: { x: to[0], y: to[1] },
  thickness,
})
/** A traced outline that is 30 to 60 mm beside the walls in the picture, as the grid makes it. */
const traced = [
  line([100, -100], [100, 5800], 150),
  line([100, 5800], [8100, 5800], 150),
  line([8100, 5800], [8100, -100], 150),
  line([8100, -100], [100, -100], 150),
]
const near = (point: Point | undefined, x: number, y: number) => {
  expect(point?.x).toBeCloseTo(x)
  expect(point?.y).toBeCloseTo(y)
}

describe('walls that are already drawn', () => {
  it('are found beside the drawn line, also in pieces', () => {
    expect(isDrawn(line([130, -130], [8040, -130]), traced)).toBe(true)
    const pieces = [line([0, 0], [3000, 0]), line([3000, 0], [8000, 0])]
    expect(isDrawn(line([0, 50], [8000, 50]), pieces)).toBe(true)
  })
  it('are not confused with a partition, a longer wall or one further away', () => {
    expect(isDrawn(line([4410, -130], [4410, 5760]), traced)).toBe(false)
    expect(isDrawn(line([130, -130], [12000, -130]), traced)).toBe(false)
    expect(isDrawn(line([130, 300], [8040, 300]), traced)).toBe(false)
  })
})

describe('joining', () => {
  it('brings a partition to the centre lines without tilting it', () => {
    const [wall] = join([line([4410, -130], [4410, 5760])], traced)
    near(wall?.from, 4410, -100)
    near(wall?.to, 4410, 5800)
  })
  it('closes an outline at its corners', () => {
    const [wall] = join([line([130, -130], [8040, -130])], traced.slice(0, 3))
    near(wall?.from, 100, -100)
    near(wall?.to, 8100, -100)
  })
  it('keeps suggestions together when one of them moves', () => {
    const top = line([130, -130], [8040, -130])
    const partition = line([4410, -130], [4410, 3000])
    const [, moved] = join(
      [top, partition],
      [traced[0], traced[2]].filter((l) => !!l),
    )
    near(moved?.from, 4410, -100)
    near(moved?.to, 4410, 3000)
  })
  it('leaves distant walls and short ones alone', () => {
    const far = line([1000, 1000], [1000, 3000])
    expect(join([far], traced)).toEqual([far])
    const stub = line([60, 2000], [140, 2000])
    expect(join([stub], traced)).toEqual([stub])
  })
  it.each(Object.keys(samples) as (keyof typeof samples)[])('keeps the walls of %s', (name) => {
    const lines = drawnLines(activeLevel(samples[name]()))
    for (const wall of lines) expect(isDrawn(wall, lines)).toBe(true)
    for (const [i, wall] of join(lines, lines).entries()) {
      near(wall.from, lines[i]?.from.x ?? 0, lines[i]?.from.y ?? 0)
      near(wall.to, lines[i]?.to.x ?? 0, lines[i]?.to.y ?? 0)
    }
  })
})
