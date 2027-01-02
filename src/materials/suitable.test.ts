import { samples } from '@fixtures'
import { expect, it } from 'vitest'
import { activeLevel, registries } from '@/core'
import { definitions } from './library'
import { suitableFor } from './suitable'

for (const definition of definitions) registries.materials.add(definition)
const level = activeLevel(samples.rectangle())

it('offers walls no carpet or steel, and every surface something', () => {
  const wall = suitableFor({ kind: 'wall', id: 'a' }, level)
  expect(wall[0]).toBe('paint')
  expect(wall).not.toContain('carpet')
  expect(wall).not.toContain('metal')
  const floor = suitableFor({ kind: 'room', id: 'a', surface: 'floor' }, level)
  expect(floor[0]).toBe('parquet')
  for (const list of [wall, floor, suitableFor(undefined, level)])
    for (const category of list)
      expect(definitions.some((material) => material.category === category)).toBe(true)
})
