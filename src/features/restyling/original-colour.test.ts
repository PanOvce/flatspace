import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three'
import { expect, it } from 'vitest'
import { coloursOf, mixed, tintFor } from './original-colour'

it('finds the tint that gives a colour, or the nearest one', () => {
  expect(mixed('#1b2a41', '#ffffff')).toBe('#1b2a41')
  expect(tintFor('#1b2a41', '#1b2a41')).toBe('#ffffff')
  expect(mixed('#c09a6b', tintFor('#c09a6b', '#806040'))).toBe('#806040')
  // Navy can't become red.
  expect(mixed('#1b2a41', tintFor('#1b2a41', '#ff0000'))).toBe('#1b0000')
})

it('names every material of an imported model with its colour', () => {
  const mesh = (name: string, color: string) =>
    new Mesh(
      new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3)),
      Object.assign(new MeshStandardMaterial({ color }), { name }),
    )
  const root = new Group().add(mesh('seat', '#1b2a41'), mesh('legs', '#334455'), mesh('', '#fff'))
  expect(coloursOf(root)).toEqual({ seat: '#1b2a41', legs: '#334455' })
})
