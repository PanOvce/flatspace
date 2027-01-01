/** Rules that must hold anywhere, tried in many places of every sample flat. */
import { samples } from '@fixtures'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import type { Item, Level, Mount, PlacementRequest, Point } from '@/contracts'
import { brokenReferences, service } from '@/core'
import { samePose, standOn } from './attach'
import { addTestTypes, box, editable, flat, randomNumbers, size } from './flats.test.helper'
import { sceneOf } from './scene'
import { bodyOf, colliding, overlapping } from './shapes'

beforeAll(() => {
  loadModules()
  addTestTypes()
})

const names = Object.keys(samples) as (keyof typeof samples)[]
type Random = ReturnType<typeof randomNumbers>

const bounds = (level: Level) => {
  const nodes = Object.values(level.nodes)
  const [xs, ys] = [nodes.map((n) => n.x), nodes.map((n) => n.y)]
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] as const
}

function randomRequest(random: Random, level: Level, mount: Mount) {
  const [left, right, top, bottom] = bounds(level)
  const sizes = {
    floor: () =>
      size(random.between(300, 2200), random.between(40, 2000), random.between(300, 1000)),
    wall: () => size(random.between(200, 1500), random.between(200, 900), random.between(10, 300)),
    ceiling: () =>
      size(random.between(100, 800), random.between(50, 800), random.between(100, 800)),
    surface: () => size(random.between(50, 500), random.between(50, 500), random.between(50, 500)),
  }
  return {
    mount,
    size: sizes[mount](),
    rotationY: random.chance(0.5) ? random.pick([0, 90, 180, -90]) : random.between(-180, 180),
    point: {
      x: random.between(left - 400, right + 400),
      y: random.chance(0.5) ? 0 : random.between(1, 2600),
      z: random.between(top - 400, bottom + 400),
    },
  } satisfies Partial<PlacementRequest>
}

const inside = (outline: Point[], p: Point) => {
  const signs = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length] as Point
    return Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
  })
  return signs.every((sign) => sign === signs[0])
}

describe.each(names)('place in %s', (name) => {
  it.each(['floor', 'wall', 'ceiling', 'surface'] as const)('%s items', (mount) => {
    const random = randomNumbers(7)
    const { put, level, project } = flat(name)
    const scene = sceneOf(level, project.defaults)
    let moved = 0
    let jumps = 0
    let valid = 0
    const rounds = 1500
    for (let i = 0; i < rounds; i++) {
      const request = randomRequest(random, level, mount)
      const result = put(request)
      const { position, rotationY, attachedTo } = result
      const context = JSON.stringify({ request, result })
      for (const value of [position.x, position.y, position.z, rotationY]) {
        if (!Number.isFinite(value)) throw new Error(context)
      }
      const shift = Math.hypot(position.x - request.point.x, position.z - request.point.z)
      if (shift > (mount === 'wall' ? 3000 : 2500 + request.size.x)) throw new Error(context)
      const body = bodyOf(position, request.size, rotationY)
      if (result.valid) {
        valid++
        // Nothing valid is inside a wall or a column.
        const hit = scene
          .solids(body.bottom, body.top)
          .some((solid) => colliding({ ...solid, bottom: 0 }, body))
        if (hit) throw new Error(`In a wall: ${context}`)
        if (mount === 'wall' && attachedTo?.kind !== 'wall') throw new Error(context)
        if (mount === 'ceiling' && attachedTo?.kind !== 'ceiling') throw new Error(context)
      }
      // Dropping it again where it already is changes nothing.
      const point = {
        x: position.x,
        y: mount === 'wall' ? position.y + request.size.y / 2 : 0,
        z: position.z,
      }
      const again = put({ ...request, rotationY, point })
      if (result.valid && !samePose(again, result)) moved++
      // A hand that shakes a little doesn't make it jump.
      const shaken = { ...request.point, x: request.point.x + 1, z: request.point.z - 1 }
      const near = put({ ...request, point: shaken })
      const jump = Math.hypot(near.position.x - position.x, near.position.z - position.z)
      if (jump > 10) jumps++
    }
    expect(valid).toBeGreaterThan(rounds / 5)
    expect(moved / rounds).toBeLessThan(0.015)
    expect(jumps / rounds).toBeLessThan(0.015)
  })

  it('gives attachments that the normalizers agree with', () => {
    const random = randomNumbers(11)
    const { store, edit, level } = editable(name)
    for (let i = 0; i < 120; i++) {
      const mount = random.pick(['floor', 'wall', 'ceiling', 'surface', 'surface'] as const)
      const request = randomRequest(random, level(), mount)
      const { defaults } = store.getState().project
      const spot = service('placement').place({ level: level(), defaults, ...request })
      const { position, rotationY, attachedTo } = spot
      const item = box(position, request.size, { rotationY, ...(attachedTo && { attachedTo }) })
      edit((draft) => void (draft.items[`new${i}`] = item))
      expect(level().items[`new${i}`]).toEqual(item)
    }
    expect(Object.values(level().items).some((i) => i.attachedTo?.kind === 'item')).toBe(true)
  })
})

it('finds the same overlaps as trying many points', () => {
  const random = randomNumbers(3)
  let found = 0
  for (let i = 0; i < 1500; i++) {
    const make = () =>
      bodyOf(
        { x: random.between(0, 1500), y: 0, z: random.between(0, 1500) },
        size(random.between(100, 1500), 100, random.between(100, 1500)),
        random.between(0, 360),
      ).outline
    const [a, b] = [make(), make()]
    let common = 0
    for (let n = 0; n < 400; n++) {
      const [p, q, r, s] = a as [Point, Point, Point, Point]
      const [u, v] = [(n % 20) / 19, Math.floor(n / 20) / 19]
      const at = (k: 'x' | 'y') =>
        (1 - u) * (1 - v) * p[k] + u * (1 - v) * q[k] + u * v * r[k] + (1 - u) * v * s[k]
      if (inside(b, { x: at('x'), y: at('y') })) common++
    }
    if (common > 0) {
      found++
      if (common > 1) expect(overlapping(a, b)).toBe(true)
    } else if (overlapping(a, b)) {
      // Only a sliver between the points that were tried: gone after shrinking a little.
      const middle = { x: (a[0]!.x + a[2]!.x) / 2, y: (a[0]!.y + a[2]!.y) / 2 }
      const smaller = a.map((c) => ({
        x: middle.x + (c.x - middle.x) * 0.8,
        y: middle.y + (c.y - middle.y) * 0.8,
      }))
      expect(overlapping(smaller, b)).toBe(false)
    }
  }
  expect(found).toBeGreaterThan(300)
})

/** What must be true after every edit. */
function check(level: Level) {
  expect(brokenReferences(level)).toEqual([])
  for (const [id, item] of Object.entries(level.items)) {
    const link = item.attachedTo
    if (link?.kind === 'item' && !samePose(standOn(level.items[link.itemId] as Item, link), item)) {
      throw new Error(`${id} isn't on ${link.itemId}: ${JSON.stringify(item)}`)
    }
    if (link?.kind === 'ceiling') {
      const height = level.rooms[link.roomId]!.ceilingHeight
      expect(item.position.y).toBeCloseTo(Math.max(0, height - item.size.y), 1)
    }
    if (link?.kind === 'wall') {
      const wall = level.walls[link.wallId]!
      const [from, to] = [level.nodes[wall.from]!, level.nodes[wall.to]!]
      const length = Math.hypot(to.x - from.x, to.y - from.y)
      const area =
        (to.x - from.x) * (item.position.z - from.y) - (to.y - from.y) * (item.position.x - from.x)
      const away = Math.abs(area) / length
      expect(away).toBeCloseTo(wall.thickness / 2 + item.size.z / 2, 1)
      expect(area > 0).toBe(link.side === 'right')
    }
  }
}

describe.each(names)('attached items in %s', (name) => {
  it.each([1, 2, 3, 4])(
    'stay attached through random edits %i, and undo brings everything back',
    (seed) => {
      const random = randomNumbers(seed)
      const { store, edit, level } = editable(name)
      const original = JSON.stringify(level())
      const place = service('placement').place
      let steps = 0
      for (let i = 0; i < 190; i++) {
        const before = store.getState().past.length
        const { defaults } = store.getState().project
        const ids = Object.keys(level().items)
        const id = random.pick(ids)
        const roll = random.between(0, 10)
        if (roll < 4 || ids.length < 8) {
          const mount = random.pick(['floor', 'wall', 'ceiling', 'surface', 'surface'] as const)
          const request = randomRequest(random, level(), mount)
          edit((draft) => {
            const { position, rotationY, attachedTo } = place({
              level: draft,
              defaults,
              ...request,
            })
            const more = { rotationY, ...(attachedTo && { attachedTo }) }
            draft.items[`r${i}`] = box(position, request.size, more)
          })
        } else if (roll < 6) {
          edit((draft) => {
            const item = draft.items[id]!
            item.position.x += random.between(-600, 600)
            item.position.z += random.between(-600, 600)
            if (random.chance(0.5)) item.rotationY += random.between(-90, 90)
          })
        } else if (roll < 7) {
          edit(
            (draft) =>
              void (draft.items[id]!.size = size(
                random.between(50, 1500),
                random.between(20, 1500),
                random.between(50, 1500),
              )),
          )
        } else if (roll < 7.5) {
          edit((draft) => void delete draft.items[id])
        } else if (roll < 9) {
          edit((draft) => {
            const node = random.pick(Object.values(draft.nodes))
            node.x += random.between(-300, 300)
            node.y += random.between(-300, 300)
          })
        } else if (roll < 9.5) {
          edit(
            (draft) =>
              void (random.pick(Object.values(draft.walls)).thickness = random.between(50, 400)),
          )
        } else {
          edit((draft) => {
            const room = random.pick(Object.values(draft.rooms))
            if (room) room.ceilingHeight = random.between(1800, 3200)
          })
        }
        steps += store.getState().past.length - before
        check(level())
      }
      expect(steps).toBeGreaterThan(120)
      expect(store.getState().past).toHaveLength(steps)
      for (let i = 0; i < steps; i++) store.undo()
      expect(JSON.stringify(level())).toBe(original)
    },
  )
})
