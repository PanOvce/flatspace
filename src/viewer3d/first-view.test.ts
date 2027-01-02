import { samples } from '@fixtures'
import { beforeAll, describe, expect, it } from 'vitest'
import { activeLevel, defaultFloorFinish, moduleContext, paint, service } from '@/core'
import geometryModule from '@/geometry/module'
import { firstView } from './first-view'
import { contains } from './plane'
import { footprint } from './spots'
import { onFloor, onWall } from './surface-looks'

beforeAll(() => geometryModule.setup(moduleContext))

describe('the first view', () => {
  it.each(Object.entries(samples))('stands in a free place in %s', (_, create) => {
    const level = activeLevel(create())
    const { position } = firstView(level, 1650)!
    const point = { x: position.x, y: position.z }
    expect(service('geometry').roomAt(level, point)).toBeDefined()
    for (const item of Object.values(level.items)) {
      if (item.position.y < 1650) expect(contains(footprint(item), point)).toBe(false)
    }
  })
  it('prefers a furnished room, and needs a room', () => {
    const level = activeLevel(structuredClone(samples.furnished()))
    const { bed } = level.items
    level.items = bed ? { bed } : {}
    const { position } = firstView(level, 1650)!
    expect(service('geometry').roomAt(level, { x: position.x, y: position.z })).toBe('bedroom')

    expect(firstView({ ...level, rooms: {} }, 1650)).toBeUndefined()
  })
})

describe('plain surfaces', () => {
  it('get boards only on a floor that nobody has chosen, in its colour', () => {
    const { base } = defaultFloorFinish()
    expect(onFloor(base)).toEqual({ materialId: 'materials.oakBoards', tint: base.tint })
    for (const use of [paint('#aabbcc'), { ...base, glossiness: 0.5 }, { materialId: 'x' }]) {
      expect(onFloor(use)).toBe(use)
    }
  })
  it('keep the colour and shine of paint on walls, and other materials', () => {
    const use = { ...paint('#aabbcc'), glossiness: 0.5 }
    expect(onWall(use)).toMatchObject({ tint: '#aabbcc', glossiness: 0.5 })
    const brick = { materialId: 'materials.redBrick' }
    expect(onWall(brick)).toBe(brick)
  })
})
