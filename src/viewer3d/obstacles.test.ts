import { samples } from '@fixtures'
import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { activeLevel, service } from '@/core'
import { obstacles } from './spots'

beforeAll(loadModules)
it('stops at a rotated box and passes under it when raised', () => {
  const level = activeLevel(samples.rectangle())
  const box = service('catalogue').createItem('catalogue.placeholder', {
    position: { x: 2000, y: 0, z: 1500 },
    size: { x: 1200, y: 800, z: 400 },
    rotationY: 90,
  })
  const walk = (y: number) => {
    const scene = { ...level, items: { box: { ...box, position: { ...box.position, y } } } }
    return service('geometry').walk(
      scene,
      { x: 800, y: 1500 },
      { x: 3200, y: 1500 },
      { radius: 200, openDoors: {}, obstacles: obstacles(scene, 1650) },
    ).x
  }
  expect(walk(0)).toBeCloseTo(1600, 0)
  expect(walk(1900)).toBe(3200)
})
