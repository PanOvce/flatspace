import { beforeAll, describe, expect, it } from 'vitest'
import { loadModules } from '@/app/load-modules'
import { type Item, type Level, type Point, projectSchema } from '@/contracts'
import { activeLevel, brokenReferences, registries, service } from '@/core'
import { starter, templates } from './templates'

beforeAll(loadModules)

const counts = { rectangle: [1, 0], studio: [2, 5], twoRooms: [3, 7] }

it.each(templates)('creates a valid independent %s project', (key) => {
  const project = projectSchema.parse(starter('Home', key))
  const level = activeLevel(project)
  const [rooms, openings] = counts[key]
  expect(Object.keys(level.rooms)).toHaveLength(rooms!)
  expect(Object.keys(level.openings)).toHaveLength(openings!)
  expect(brokenReferences(level)).toEqual([])
  expect(starter('Home', key).id).not.toBe(project.id)
})

it('leaves the rectangle empty', () => {
  expect(activeLevel(starter('Home', 'rectangle')).items).toEqual({})
})

const nameOf = (item: Item) => (item.source.kind === 'catalogue' ? item.source.typeId : 'model')
const isRug = (item: Item) => registries.itemTypes.get(nameOf(item))?.solid === false

/** Corners and sides of an item's footprint, every few centimetres. */
function edgeOf({ position, rotationY, size }: Item): Point[] {
  const angle = (rotationY * Math.PI) / 180
  const points: Point[] = []
  for (let i = 0; i <= 40; i++) {
    for (let j = 0; j <= 40; j++) {
      const [x, z] = [(i / 40 - 0.5) * (size.x - 2), (j / 40 - 0.5) * (size.z - 2)]
      points.push({
        x: position.x + x * Math.cos(angle) + z * Math.sin(angle),
        y: position.z - x * Math.sin(angle) + z * Math.cos(angle),
      })
    }
  }
  return points
}

/** Along the wall from its start, and out of its middle towards the left. */
function wallAxes(level: Level, wallId: string) {
  const wall = level.walls[wallId]!
  const [a, b] = [level.nodes[wall.from]!, level.nodes[wall.to]!]
  const long = Math.hypot(b.x - a.x, b.y - a.y)
  const along = { x: (b.x - a.x) / long, y: (b.y - a.y) / long }
  return (p: Point) => ({
    along: (p.x - a.x) * along.x + (p.y - a.y) * along.y,
    left: (p.x - a.x) * along.y - (p.y - a.y) * along.x,
    half: wall.thickness / 2,
  })
}

describe.each(['studio', 'twoRooms'] as const)('the furnished %s', (key) => {
  const open = () => {
    const project = starter('Home', key)
    return { project, level: activeLevel(project) }
  }

  it('has nothing standing in something else, in a wall or outside', () => {
    const { project, level } = open()
    const { kitchenFit, overlaps, place } = service('placement')
    const groups = new Set<string>()
    for (const [id, item] of Object.entries(level.items)) {
      // Parts of one kitchen touch on purpose.
      const others = overlaps(level, project.defaults, id).filter(
        (other) => !item.groupId || level.items[other]?.groupId !== item.groupId,
      )
      expect(
        others.map((other) => nameOf(level.items[other]!)),
        nameOf(item),
      ).toEqual([])
      const rooms = new Set(edgeOf(item).map((p) => service('geometry').roomAt(level, p)))
      expect([rooms.size, rooms.has(undefined)], nameOf(item)).toEqual([1, false])
      if (item.groupId) groups.add(item.groupId)
      // It stays where it is when somebody picks it up and puts it back.
      else if (item.attachedTo?.kind === 'wall') {
        const { x, y, z } = item.position
        const { position } = place({
          level,
          defaults: project.defaults,
          itemId: id,
          size: item.size,
          mount: 'wall',
          rotationY: item.rotationY,
          point: { x, y: y + item.size.y / 2, z },
        })
        expect(Math.hypot(position.x - x, position.y - y, position.z - z)).toBeLessThan(1)
      }
    }
    expect(groups.size).toBe(1)
    for (const id of groups) expect(kitchenFit(level, project.defaults, id)).toBe('fits')
  })

  it('has doors that open, and nothing in their way on either side', () => {
    const { level } = open()
    const doors = Object.values(level.openings).filter(({ kind }) => kind === 'door')
    expect(doors.length).toBeGreaterThan(1)
    for (const { wallId, offset, width, swing } of doors) {
      expect(swing).toBeDefined()
      const at = wallAxes(level, wallId)
      for (const item of Object.values(level.items)) {
        if (isRug(item) || item.position.y > 2100) continue
        for (const point of edgeOf(item)) {
          const { along, left, half } = at(point)
          const inFront = along > offset && along < offset + width
          expect(inFront && Math.abs(left) < half + width, nameOf(item)).toBe(false)
        }
      }
    }
  })

  it('leaves windows free, except for curtains and low things', () => {
    const { level } = open()
    for (const { kind, wallId, offset, width, sill } of Object.values(level.openings)) {
      if (kind !== 'window') continue
      const at = wallAxes(level, wallId)
      for (const item of Object.values(level.items)) {
        if (nameOf(item) === 'catalogue.curtains' || item.position.y + item.size.y <= sill) continue
        for (const point of edgeOf(item)) {
          const { along, left, half } = at(point)
          const covers = along > offset && along < offset + width && Math.abs(left) < half + 100
          expect(covers, nameOf(item)).toBe(false)
        }
      }
    }
  })

  it('has a kitchen, a bathroom, a place to sleep and light in every room', () => {
    const { level } = open()
    const names = new Set(Object.values(level.items).map(nameOf))
    for (const name of ['toilet', 'washbasin', 'bed', 'sofa', 'table', 'tv', 'curtains'])
      expect(names).toContain(`catalogue.${name}`)
    expect(names).toContain('kitchen.sink')
    const lit = Object.values(level.items)
      .filter((item) => registries.itemTypes.get(nameOf(item))?.light)
      .map(({ position: { x, z } }) => service('geometry').roomAt(level, { x, y: z }))
    expect(new Set(lit)).toEqual(new Set(Object.keys(level.rooms)))
  })
})
