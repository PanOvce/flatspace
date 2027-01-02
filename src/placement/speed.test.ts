import { beforeAll, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Mount } from '@/contracts'
import { service } from '@/core'
import { box, editable, randomNumbers, size } from './flats.test.helper'

beforeAll(loadModules)

const median = (times: number[]) => times.sort((a, b) => a - b)[times.length >> 1] as number

// Other test files run at the same time and can slow down one attempt. A real slowdown fails them all.
it('places within a fraction of a frame among 200 items', { retry: 2 }, () => {
  const random = randomNumbers(5)
  const { edit, level, store } = editable('awkward')
  const { defaults } = store.getState().project
  edit((draft) => {
    for (let i = 0; i < 200; i++) {
      const spot = service('placement').place({
        level: draft,
        defaults,
        size: size(400, 500, 300),
        mount: 'surface',
        rotationY: random.between(0, 360),
        point: { x: random.between(0, 9000), y: 0, z: random.between(300, 6500) },
      })
      draft.items[`i${i}`] = box(spot.position, size(400, 500, 300), {
        rotationY: spot.rotationY,
        ...(spot.attachedTo && { attachedTo: spot.attachedTo }),
      })
    }
  })
  expect(Object.keys(level().items)).toHaveLength(200)
  const measured: Record<string, number> = {}
  for (const mount of ['floor', 'wall', 'ceiling', 'surface'] as Mount[]) {
    const times: number[] = []
    for (let i = 0; i < 400; i++) {
      const point = { x: random.between(0, 9000), y: 0, z: random.between(300, 6500) }
      const start = performance.now()
      service('placement').place({
        level: level(),
        defaults,
        itemId: 'i7',
        size: size(400, 500, 300),
        mount,
        rotationY: 0,
        point,
      })
      times.push(performance.now() - start)
    }
    measured[mount] = median(times)
  }
  // The whole update of a drag: place on a draft, then all normalizers.
  const gesture = store.beginGesture('test')
  const times: number[] = []
  for (let i = 0; i < 200; i++) {
    const point = { x: random.between(0, 9000), y: 0, z: random.between(300, 6500) }
    const start = performance.now()
    gesture.update((draft, project) => {
      const item = draft.items.i7!
      const spot = service('placement').place({
        level: draft,
        defaults: project.defaults,
        itemId: 'i7',
        size: item.size,
        mount: 'surface',
        rotationY: item.rotationY,
        point,
      })
      item.position = spot.position
    })
    times.push(performance.now() - start)
  }
  gesture.commit()
  measured.drag = median(times)
  if (process.env.SHOW_SPEED) console.log(measured)
  // Measured at 1 ms or less for place alone. The limit is high because other programs may be busy.
  for (const time of Object.values(measured)) expect(time).toBeLessThan(4)
})
