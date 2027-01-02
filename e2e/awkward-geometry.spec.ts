import { createHash } from 'node:crypto'
import { expect, type Page, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'

const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const walls = (page: Page) => plan(page).locator('[data-kind=wall]')
const rooms = (page: Page) => plan(page).locator('[data-kind=room]')
const windowBox = (page: Page) => plan(page).locator('[data-kind=opening] rect').first()

/** Nodes of one room, counter-clockwise, going along both sides of walls that end inside it. */
const around = ['a', 'f', 'g', 'h', 'g', 'f', 'b', 'c', 'd', 'p', 'q', 'p']
const nodes = {
  a: [0, 0],
  b: [0, 4000],
  c: [8000, 4000],
  d: [8000, 0],
  // A partition that ends at the face of the wall: the room is one, but its floor is in two parts.
  p: [4000, 0],
  q: [4000, 3940],
  // A thick wall with a stub at its end that is shorter than the wall is thick.
  f: [0, 2000],
  g: [1500, 2000],
  h: [1350, 2090],
} as const

function flat() {
  const finish = (tint: string) => ({ base: { materialId: 'materials.paint', tint }, zones: [] })
  const names = ['af', 'fb', 'bc', 'cd', 'dp', 'pa', 'pq', 'fg', 'gh']
  const wall = ([from, to]: string) => ({
    from,
    to,
    thickness: from === 'f' && to === 'g' ? 400 : 120,
    left: finish('#f4f1ea'),
    right: finish('#f4f1ea'),
  })
  const wallSides = around.map((from, i) => {
    const to = around[(i + 1) % around.length]
    return names.includes(`${from}${to}`)
      ? { wallId: `${from}${to}`, side: 'left' }
      : { wallId: `${to}${from}`, side: 'right' }
  })
  const level = {
    nodes: Object.fromEntries(Object.entries(nodes).map(([id, [x, y]]) => [id, { x, y }])),
    walls: Object.fromEntries(names.map((name) => [name, wall(name)])),
    // From x = 7040 to 6040 in the plan, because its wall runs to the left.
    openings: {
      window: {
        wallId: 'dp',
        kind: 'window',
        offset: 960,
        width: 1000,
        height: 1300,
        sill: 900,
        parts: {},
      },
    },
    rooms: {
      room: {
        wallSides,
        name: 'Studio',
        ceilingHeight: 2600,
        floor: finish('#c9a57b'),
        ceiling: finish('#ffffff'),
      },
    },
    columns: {},
    items: {},
  }
  return {
    formatVersion: 1,
    id: 'awkward-geometry',
    name: 'Awkward geometry',
    northAngle: 0,
    defaults: { wallHeight: 2600, wallThickness: 120 },
    levels: [level],
    sun: { elevation: 40, direction: 200, strength: 1 },
    customMaterials: [],
    palette: [],
  }
}

async function open(page: Page) {
  const project = strToU8(JSON.stringify(flat()))
  const manifest = {
    app: 'flatspace',
    fileVersion: 1,
    projectHash: createHash('sha256').update(project).digest('hex'),
    assets: {},
  }
  const file = zipSync({
    'project.json': project,
    'manifest.json': strToU8(JSON.stringify(manifest)),
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByLabel('Flatspace file').setInputFiles({
    name: 'awkward.flatspace',
    mimeType: 'application/zip',
    buffer: Buffer.from(file),
  })
  await expect(walls(page)).toHaveCount(9)
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'Zoom to fit' }).click()
}

/** Where a place in the plan, in millimetres, is on the screen. */
const onScreen = (page: Page, x: number, y: number) =>
  walls(page)
    .first()
    .evaluate(
      (element, [px, py]) => {
        const matrix = (element as SVGGraphicsElement).getScreenCTM()
        if (!matrix) throw new Error('Not drawn')
        const point = new DOMPoint(px, py).matrixTransform(matrix)
        return { x: point.x, y: point.y }
      },
      [x, y] as const,
    )

test('a flat with stubs and a nearly split room opens, and its window stays visible', async ({
  page,
}, info) => {
  test.setTimeout(120_000)
  page.on('pageerror', (error) => {
    throw error
  })
  await open(page)
  await expect(rooms(page)).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('plan.png') })

  // A wall that ends beside the window, but whose thickness covers 20 mm of it.
  await page.getByRole('button', { name: 'Wall', exact: true }).click()
  for (const [x, y] of [
    [6000, 2000],
    [6000, 0],
  ] as const) {
    const at = await onScreen(page, x, y)
    await page.mouse.move(at.x, at.y)
    await page.mouse.click(at.x, at.y)
  }
  await page.keyboard.press('Escape')
  await expect(walls(page)).toHaveCount(11)
  await expect(windowBox(page)).toHaveAttribute('x', '940')
  await expect(windowBox(page)).toHaveAttribute('width', '1000')
  await page.screenshot({ path: info.outputPath('window.png') })
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(windowBox(page)).toHaveAttribute('x', '960')

  await page.getByRole('button', { name: 'Walk' }).click()
  await expect(page.locator('[data-marker][transform]')).toHaveCount(1)
  await page.waitForTimeout(1000)
  await page.screenshot({ path: info.outputPath('walk.png') })
})
