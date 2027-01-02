/** The two furnished flats. Everything in them can be moved, changed and deleted as usual. */
import type { Level, Project } from '@/contracts'
import { kit } from './template-kit'

const W = 8000
const H = 5500
/** The wall between the two halves. */
const M = 4500

const SAGE = '#cfd8cd'
const SAND = '#e6d9c6'
const TILES = { materialId: 'materials.metroTile' }
const STONE_FLOOR = { materialId: 'materials.slateTile', tint: '#8b9092' }
const LIGHT_FLOOR = { materialId: 'materials.terrazzo' }
const WALNUT = { materialId: 'materials.walnut', tint: '#6f4b33' }

type Draw = (level: Level, project: Pick<Project, 'defaults' | 'northAngle'>) => void

/** One room to live, cook and sleep in, and a bathroom. */
export const studio: Draw = (level, project) => {
  const B = 2300
  // The sun comes in through the large windows.
  project.northAngle = 180
  const flat = kit(level, project, {
    a: [0, 0],
    top: [M, 0],
    b: [W, 0],
    right: [W, B],
    c: [W, H],
    d: [0, H],
    end: [M, B],
  })
  flat.walls('a-top', 'top-b', 'b-right', 'right-c', 'c-d', 'd-a', 'top-end', 'end-right')
  const main = flat.room(['a', 'd', 'c', 'right', 'end', 'top'])
  const bathroom = flat.room(['top', 'end', 'right', 'b'], { walls: TILES, floor: STONE_FLOOR })
  flat.paintWall('d-a', 'right', SAGE)

  flat.window('a-top', 500)
  flat.window('right-c', 1200)
  flat.window('top-b', 1750, 700, 600, 1500)
  flat.door('c-d', W - 4400, 'right-out')
  flat.door('top-end', 700, 'right-in', 800)

  // Living
  flat.put('rug', 2750, 1450, 0, { size: [2300, 12, 1700], looks: { body: '#d9cdb8' } })
  flat.put('sofa', 2750, 2700, 180, { size: [1900, 820, 900], looks: { body: '#6f8a86' } })
  const coffee = flat.put('table', 2750, 1560, 0, { size: [950, 400, 520] })
  flat.on(coffee, 'aloe', 260, 20)
  const low = flat.against('chest', 'a-top', 'right', [2950, 0], {
    size: [1300, 480, 400],
    options: { drawers: 2 },
  })
  flat.on(low, 'lidded-box', -420, 0, 0, { size: [320, 190, 250] })
  flat.hang('tv', 'a-top', 'right', [2950, 0], 860)
  flat.against('curtains', 'a-top', 'right', [1250, 0], { size: [2100, 2450, 140] })
  flat.put('armchair', 790, 1500, 75)
  flat.put('floor-lamp', 330, 620)

  // Sleeping
  const shelf = flat.against('shelf', 'd-a', 'right', [0, 2620], { looks: { body: WALNUT } })
  flat.on(shelf, 'crate', 0, 0, 0, { size: [420, 220, 260] })
  const night = flat.against('chest', 'd-a', 'right', [0, 3470], {
    size: [450, 500, 400],
    options: { drawers: 2 },
  })
  flat.on(night, 'desk-lamp', 0, 0)
  flat.against('bed', 'd-a', 'right', [0, 4580], { looks: { bedding: '#a9b8a4' } })
  flat.hang('print-dusk', 'd-a', 'right', [0, 4230], 1250)
  flat.hang('print-orbit', 'd-a', 'right', [0, 4930], 1250)
  flat.against('wardrobe', 'c-d', 'right', [2810, H], { size: [1100, 2100, 600] })

  // Cooking and eating
  const tops = flat.kitchen('end-right', 'right', [450, 3500], '#7d9488')
  if (tops[0]) {
    flat.on(tops[0], 'jar-pasta', -220, -170)
    flat.on(tops[0], 'jar-rice', -70, -170)
    flat.on(tops[0], 'jar-beans', 80, -170)
  }
  const table = flat.put('table', 6300, 4400, 90, { size: [1200, 750, 800] })
  flat.on(table, 'aloe', 0, 0, 0, { size: [240, 300, 240] })
  for (const y of [4095, 4705]) {
    flat.put('chair', 5545, y, 90)
    flat.put('chair', 7055, y, -90)
  }
  flat.against('curtains', 'right-c', 'right', [W, 4250], { size: [2100, 2450, 140] })
  flat.hang('print-mars', 'c-d', 'right', [5150, H], 1150)
  flat.ceilingLamp(main, 6300, 4400)
  flat.ceilingLamp(main, 2750, 3450)

  // Bathroom
  flat.against('washbasin', 'top-b', 'right', [5500, 0], { size: [800, 1000, 480] })
  flat.against('toilet', 'top-b', 'right', [6600, 0])
  flat.against('shower', 'top-b', 'right', [7490, 0])
  flat.put('rug', 6650, 1350, 0, { size: [900, 12, 550], looks: { body: '#e9e4da' } })
  const towels = flat.against('chest', 'end-right', 'left', [6300, B], {
    size: [800, 800, 380],
    options: { drawers: 3 },
    looks: { body: '#8d9c92', fronts: '#8d9c92' },
  })
  flat.on(towels, 'lidded-box', -180, 0, 0, { size: [320, 190, 250] })
  flat.on(towels, 'aloe', 230, 0)
  flat.ceilingLamp(bathroom, 6200, 1200)
}

/** A living room with a kitchen, a bedroom and a bathroom. */
export const twoRooms: Draw = (level, project) => {
  const B = 3300
  project.northAngle = 180
  const flat = kit(level, project, {
    a: [0, 0],
    top: [M, 0],
    b: [W, 0],
    right: [W, B],
    c: [W, H],
    bottom: [M, H],
    d: [0, H],
    middle: [M, B],
  })
  flat.walls('a-top', 'top-b', 'b-right', 'right-c', 'c-bottom', 'bottom-d', 'd-a')
  flat.walls('top-middle', 'middle-bottom', 'middle-right')
  const living = flat.room(['a', 'd', 'bottom', 'middle', 'top'])
  const bedroom = flat.room(['top', 'middle', 'right', 'b'])
  const bathroom = flat.room(['middle', 'bottom', 'c', 'right'], {
    walls: TILES,
    floor: LIGHT_FLOOR,
  })
  flat.paintWall('top-middle', 'right', SAND)
  flat.paintWall('b-right', 'right', SAGE)

  flat.window('a-top', 1400)
  flat.window('d-a', 3450)
  flat.window('top-b', 1000)
  flat.window('c-bottom', 800, 900, 600, 1500)
  flat.door('bottom-d', 1200, 'right-out')
  flat.door('top-middle', 2200, 'right-in')
  flat.door('middle-bottom', 1150, 'right-in', 800)

  // Living
  flat.put('rug', 2150, 1250, 90, { size: [2000, 12, 2500], looks: { body: '#c9b9a0' } })
  flat.against('sofa', 'd-a', 'right', [0, 1250], { looks: { body: '#51697a' } })
  const coffee = flat.put('table', 1750, 1250, 90, {
    size: [1000, 400, 550],
    looks: { body: WALNUT, legs: WALNUT },
  })
  flat.on(coffee, 'aloe', -250, 30)
  const low = flat.against('chest', 'top-middle', 'right', [M, 1300], {
    size: [1500, 480, 400],
    options: { drawers: 2 },
    looks: { body: WALNUT, fronts: WALNUT },
  })
  flat.on(low, 'lidded-box', 520, 0, 0, { size: [320, 190, 250] })
  flat.hang('tv', 'top-middle', 'right', [M, 1300], 860)
  flat.against('curtains', 'a-top', 'right', [2150, 0], { size: [2100, 2450, 140] })
  flat.put('rubber-tree', 3650, 430, 0, { size: [620, 1250, 620] })
  flat.put('floor-lamp', 320, 2530)

  // Cooking and eating
  const tops = flat.kitchen('d-a', 'right', [0, 2700], '#4f6475')
  if (tops[0]) {
    flat.on(tops[0], 'jar-pasta', 180, -170)
    flat.on(tops[0], 'jar-rice', 320, -170)
  }
  const table = flat.put('table', 2400, 3480, 90, { size: [1300, 750, 800] })
  flat.on(table, 'jar-beans', 150, 0)
  flat.on(table, 'aloe', -130, 0, 0, { size: [240, 300, 240] })
  for (const y of [3170, 3790]) {
    flat.put('chair', 1645, y, 90)
    flat.put('chair', 3155, y, -90)
  }
  flat.against('chest', 'bottom-d', 'right', [1550, H], {
    size: [1000, 800, 350],
    looks: { body: '#eeece6', fronts: '#eeece6' },
  })
  flat.hang('print-mars', 'bottom-d', 'right', [1550, H], 1200)
  flat.ceilingLamp(living, 2400, 3480)
  flat.ceilingLamp(living, 2150, 1400)

  // Bedroom
  flat.against('wardrobe', 'top-middle', 'left', [M, 1120], {
    size: [1800, 2200, 600],
    options: { doors: 4 },
  })
  flat.against('curtains', 'top-b', 'right', [6250, 0], { size: [2100, 2450, 140] })
  flat.against('bed', 'b-right', 'right', [W, 1110], { looks: { bedding: '#b98f76' } })
  flat.hang('print-dusk', 'b-right', 'right', [W, 1110], 1300)
  const night = flat.against('chest', 'b-right', 'right', [W, 2170], {
    size: [420, 500, 400],
    options: { drawers: 2 },
  })
  flat.on(night, 'desk-lamp', 0, 0)
  const desk = flat.against('desk', 'middle-right', 'left', [7230, B], { size: [1200, 740, 600] })
  flat.on(desk, 'aloe', -480, -150, 0, { size: [200, 250, 200] })
  flat.on(desk, 'lidded-box', 430, -120, 0, { size: [280, 170, 220] })
  flat.put('chair', 7240, 2290, 0)
  flat.against('shelf', 'middle-right', 'left', [6080, B])
  flat.ceilingLamp(bedroom, 5600, 1500)

  // Bathroom
  flat.against('toilet', 'middle-right', 'right', [5150, B])
  flat.against('washbasin', 'middle-right', 'right', [6150, B], {
    size: [900, 1000, 480],
    looks: { body: WALNUT, fronts: WALNUT },
  })
  flat.against('shelf', 'middle-right', 'right', [7300, B], {
    size: [600, 1700, 300],
    options: { shelves: 4, back: false },
  })
  flat.against('bath', 'c-bottom', 'right', [7090, H])
  flat.put('rug', 6900, 4320, 0, { size: [1000, 12, 550], looks: { body: '#8fa3a8' } })
  flat.ceilingLamp(bathroom, 6200, 4350)
}
