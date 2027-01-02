import 'fake-indexeddb/auto'
import { Box3, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import type { StorageService } from '@/contracts'
import { moduleContext } from '@/core'
import { sample } from './sample'
import { models, warnings } from './service'

it('imports, rotates, scales and keeps placed assets after library removal', async () => {
  let asset: Blob | undefined
  moduleContext.provide('storage', {
    putAsset: async (file: Blob) => {
      asset = file
      return 'one'
    },
    getAsset: async () => asset,
  } as unknown as StorageService)
  const file = new File([sample()], 'Shelf.glb')
  const { info } = await models.inspect(file)
  expect(info).toMatchObject({
    name: 'Shelf',
    size: { x: 2000, y: 1000, z: 500 },
    triangles: 1,
    parts: ['Oak'],
  })
  expect(warnings({ ...info, triangles: 100001, size: { x: 1, y: 2, z: 3 } })).toHaveLength(2)
  const saved = await models.add(file, {
    ...info,
    frontRotation: 90,
    size: { x: 250, y: 500, z: 1000 },
  })
  expect(await models.list()).toEqual([saved])
  await models.remove('one')
  expect(await models.list()).toEqual([])
  const root = await models.load('one')
  expect(await models.load('one')).toBe(root)
  const box = new Box3().setFromObject(root, true)
  expect(box.min.y).toBeCloseTo(0)
  expect(box.getCenter(new Vector3()).length()).toBeCloseTo(0.25)
  expect(box.getSize(new Vector3()).z).toBeCloseTo(1)
})
it('blocks linked resources before decoding', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch')
  try {
    for (const file of [
      new Blob(['bad']),
      sample({ images: [{ uri: 'https://example.invalid/t.png' }] }),
      sample({ buffers: [{ uri: '../file.bin' }] }),
      sample({ nodes: [] }),
    ])
      await expect(models.inspect(file)).rejects.toThrow()
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    fetch.mockRestore()
  }
})
