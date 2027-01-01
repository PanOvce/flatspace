/**
 * Sample flats. Every module must work on all of them. Open one in the app with
 * `?sample=awkward`; samples are never saved.
 */
import type { Project } from '@/contracts'
import { defaultWallFinish, paintedPart, surface } from '@/core'
import { build } from './build'

/** One room of 4 x 3 m between wall centre lines. */
const rectangle = () =>
  build({
    name: 'rectangle',
    nodes: { a: [0, 0], b: [0, 3000], c: [4000, 3000], d: [4000, 0] },
    walls: [
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'd'],
      ['d', 'a'],
    ],
    rooms: { room: { around: ['a', 'b', 'c', 'd'], name: 'Room' } },
  })

/** An L-shaped living room and a bedroom in its corner, joined by a door. */
const twoRooms = () =>
  build({
    name: 'two-rooms',
    nodes: {
      a: [0, 0],
      b: [0, 6000],
      c: [7000, 6000],
      d: [7000, 3000],
      e: [7000, 0],
      f: [3500, 0],
      g: [3500, 3000],
    },
    walls: [
      ['a', 'b', { thickness: 300 }],
      ['b', 'c', { thickness: 300 }],
      ['c', 'd', { thickness: 300 }],
      ['d', 'e', { thickness: 300 }],
      ['e', 'f', { thickness: 300 }],
      ['f', 'a', { thickness: 300 }],
      ['f', 'g'],
      ['g', 'd'],
    ],
    rooms: {
      living: { around: ['a', 'b', 'c', 'd', 'g', 'f'], name: 'Living room' },
      bedroom: { around: ['f', 'g', 'd', 'e'], name: 'Bedroom', ceilingHeight: 2450 },
    },
    openings: {
      entrance: { wallId: 'a-b', kind: 'door', offset: 4500, width: 900 },
      inner: { wallId: 'g-d', kind: 'door', offset: 400, swing: 'right-out' },
      south: { wallId: 'b-c', kind: 'window', offset: 1500, width: 2400, height: 2200, sill: 100 },
      east: { wallId: 'd-e', kind: 'window', offset: 900 },
    },
  })

/** `two-rooms` with furniture, including things that hang, stand on others and overlap. */
const furnished = () => {
  const project = twoRooms()
  const extra = build({
    name: 'furnished',
    nodes: {},
    walls: [],
    rooms: {},
    items: {
      table: { position: { x: 2000, y: 0, z: 3500 }, size: { x: 1600, y: 750, z: 900 } },
      vase: {
        position: { x: 2300, y: 750, z: 3400 },
        size: { x: 150, y: 300, z: 150 },
        attachedTo: {
          kind: 'item',
          itemId: 'table',
          offset: { x: 300, y: 750, z: -100 },
          rotation: 0,
        },
        parts: { body: paintedPart('#3f7fb5') },
      },
      sofa: {
        position: { x: 4500, y: 0, z: 5300 },
        size: { x: 2200, y: 800, z: 900 },
        rotationY: 180,
      },
      tilted: {
        position: { x: 5200, y: 0, z: 4200 },
        size: { x: 800, y: 900, z: 800 },
        rotationY: 30,
      },
      picture: {
        // On the living room side of a-b, whose inner face is at x = 150.
        position: { x: 165, y: 1400, z: 2000 },
        size: { x: 700, y: 500, z: 30 },
        rotationY: 90,
        attachedTo: { kind: 'wall', wallId: 'a-b', side: 'left', at: { x: 4000, y: 1400 } },
      },
      lamp: {
        position: { x: 2000, y: 2300, z: 3500 },
        size: { x: 400, y: 300, z: 400 },
        attachedTo: { kind: 'ceiling', roomId: 'living' },
      },
      bed: { position: { x: 5600, y: 0, z: 1500 }, size: { x: 1600, y: 500, z: 2000 } },
      bedside: { position: { x: 4700, y: 0, z: 800 }, size: { x: 450, y: 500, z: 400 } },
    },
  })
  const level = project.levels[0]
  Object.assign(level?.items ?? {}, extra.levels[0]?.items)
  return { ...project, id: extra.id, name: extra.name }
}

/**
 * Sharp and slanted corners, a crossing of four walls, different thicknesses and ceilings, a
 * free-standing room inside another one, an unclosed wall, a half-height wall and a column.
 * Rooms detected from its walls must have these ids, except that `hall` gets `core` as a hole.
 */
const awkward = () =>
  build({
    name: 'awkward',
    nodes: {
      a: [0, 0],
      b: [-900, 7000],
      c: [5000, 7000],
      d: [11000, 7000],
      e: [5000, 0],
      m: [5000, 3500],
      w: [-450, 3500],
      o: [9000, 3500],
      p: [1000, 4500],
      q: [1000, 6000],
      r: [2500, 6000],
      s: [2500, 4500],
      t: [1500, 3500],
      u: [1500, 2200],
    },
    walls: [
      ['a', 'w', { thickness: 400 }],
      ['w', 'b', { thickness: 400 }],
      ['b', 'c', { thickness: 400 }],
      ['c', 'd', { thickness: 250 }],
      ['d', 'o', { thickness: 250 }],
      ['o', 'e', { thickness: 250 }],
      ['e', 'a', { thickness: 400 }],
      ['e', 'm'],
      ['m', 'c'],
      ['w', 't'],
      ['t', 'm'],
      ['m', 'o', { thickness: 80 }],
      ['p', 'q'],
      ['q', 'r'],
      ['r', 's'],
      ['s', 'p'],
      ['t', 'u', { height: 1100, left: surface(defaultWallFinish().base) }],
    ],
    rooms: {
      north: { around: ['a', 'w', 't', 'u', 't', 'm', 'e'], name: 'North' },
      hall: { around: ['w', 'b', 'c', 'm', 't'], name: 'Hall', ceilingHeight: 3000 },
      core: { around: ['p', 'q', 'r', 's'], name: 'Core', ceilingHeight: 2200 },
      east: { around: ['m', 'c', 'd', 'o'], name: 'East' },
      wedge: { around: ['e', 'm', 'o'], name: 'Wedge' },
    },
    openings: {
      slanted: { wallId: 'a-w', kind: 'window', offset: 1000, width: 900 },
      first: { wallId: 'm-c', kind: 'door', offset: 200 },
      second: { wallId: 'm-c', kind: 'opening', offset: 1100 },
      full: { wallId: 'm-o', kind: 'opening', offset: 1000, height: 2600 },
      hatch: { wallId: 's-p', kind: 'door', offset: 350, width: 700 },
    },
    columns: {
      pillar: {
        position: { x: 3500, y: 1500 },
        size: { x: 300, y: 2600, z: 300 },
        rotation: 20,
        finish: defaultWallFinish(),
      },
    },
  })

export const samples = {
  rectangle,
  'two-rooms': twoRooms,
  furnished,
  awkward,
} satisfies Record<string, () => Project>

export type SampleName = keyof typeof samples
