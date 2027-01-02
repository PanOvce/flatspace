import { BoxGeometry, Mesh, MeshBasicMaterial } from 'three'
import { expect, it } from 'vitest'
import { dress, pickedMaterial } from './ItemsLayer'
import { WALL_SLOTS, wallTarget } from './walls'

it('keeps each imported part pickable after applying one shared finish', () => {
  const parts = ['seat', 'frame'].map((name) => new MeshBasicMaterial({ name }))
  const source = new Mesh(new BoxGeometry(), parts)
  const finish = new MeshBasicMaterial()
  const copy = dress(source, {}, () => finish) as Mesh
  expect(copy.material).toEqual([finish, finish])
  expect(pickedMaterial(copy, 0)?.name).toBe('seat')
  expect(pickedMaterial(copy, 1)?.name).toBe('frame')
  expect(finish.name).toBe('')
})

it('selects a zone relative to its wall side and clears it on a bare face', () => {
  expect(wallTarget(WALL_SLOTS.left, 2)).toEqual({ side: 'left' })
  expect(wallTarget(WALL_SLOTS.right, 2)).toEqual({ side: 'right' })
  expect(wallTarget(WALL_SLOTS.zones + 1, 2)).toEqual({ side: 'left', zone: 1 })
  expect(wallTarget(WALL_SLOTS.zones + 2, 2)).toEqual({ side: 'right', zone: 0 })
  expect(wallTarget(WALL_SLOTS.zones, 0)).toEqual({ side: 'right', zone: 0 })
})
