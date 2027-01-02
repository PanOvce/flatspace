/**
 * One person makes one flat, from a picture to an exported file. The tests share a page and run in
 * order, so that every step works on what the steps before it left behind.
 */
import { readFile } from 'node:fs/promises'
import { type Browser, expect, type Page, test } from '@playwright/test'
import type { Level, Project } from '@/contracts'
import { show3d, showFurnish, showPlan, showProjects, showScene } from './layout'

test.describe.configure({ mode: 'serial', timeout: 120_000 })

let page: Page
const errors: string[] = []

async function open(browser: Browser) {
  const opened = await browser.newPage()
  opened.on('pageerror', (error) => errors.push(String(error)))
  return opened
}
test.beforeAll(async ({ browser }) => {
  page = await open(browser)
  await page.goto('/')
})
test.afterEach(() => expect(errors).toEqual([]))
test.afterAll(() => page.close())

const button = (name: string) => page.getByRole('button', { name, exact: true })
const region = (name: string) => page.getByRole('region', { name, exact: true })
const suggestions = () => page.locator('[data-suggestion]')
const items = () => page.locator('[data-kind=item]')

/** The stored project, once everything is saved. */
async function project(on = page): Promise<Project> {
  // Without a graphics card the first 3D pictures can hold up saving for seconds.
  await expect(on.getByText('Saved', { exact: true })).toBeVisible({ timeout: 30_000 })
  const all = await on.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('flatspace')
      request.onsuccess = () => resolve(request.result)
    })
    const rows = await new Promise<{ data: unknown }[]>((resolve) => {
      const request = database.transaction('projects').objectStore('projects').getAll()
      request.onsuccess = () => resolve(request.result)
    })
    database.close()
    return rows.map(({ data }) => data)
  })
  expect(all).toHaveLength(1)
  return all[0] as Project
}
const level = async () => (await project()).levels[0] as Level

/** Where a pixel of the imported picture is on the screen. */
async function onPicture(x: number, y: number) {
  return page.locator('svg image').evaluate(
    (image, [x, y]) => {
      const matrix = (image as SVGGraphicsElement).getScreenCTM()
      const point = new DOMPoint(x, y).matrixTransform(matrix ?? undefined)
      return [point.x, point.y] as const
    },
    [x, y] as const,
  )
}
async function clickPicture(x: number, y: number) {
  const point = await onPicture(x, y)
  await page.mouse.move(...point)
  await page.mouse.click(...point)
}

// The outline and the partition in the picture. One pixel is 10 mm, and nothing is on the grid.
const [LEFT, MIDDLE, RIGHT, TOP, BOTTOM] = [213, 641, 1004, 137, 726]

test('import a picture and set its scale', async () => {
  const data = await page.evaluate(
    ([left, middle, right, top, bottom]) => {
      const canvas = document.createElement('canvas')
      canvas.width = 1200
      canvas.height = 900
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No 2D canvas')
      context.fillStyle = '#fff'
      context.fillRect(0, 0, 1200, 900)
      context.lineWidth = 14
      context.strokeRect(left, top, middle - left, bottom - top)
      context.strokeRect(middle, top, right - middle, bottom - top)
      return canvas.toDataURL().split(',')[1] ?? ''
    },
    [LEFT, MIDDLE, RIGHT, TOP, BOTTOM] as const,
  )
  await button('Import a picture or PDF').click()
  await page.getByLabel('File with the floor plan').setInputFiles({
    name: 'flat.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  })
  await button('Next').click()
  await button('Next').click()
  const stage = page.getByRole('application', { name: 'Set the scale' })
  await expect(stage).toBeVisible()
  const box = await stage.boundingBox()
  if (!box) throw new Error('No stage')
  const scale = Math.min((box.width - 48) / 1200, (box.height - 48) / 900)
  for (const x of [LEFT, RIGHT])
    await page.mouse.click(
      box.x + box.width / 2 + (x - 600) * scale,
      box.y + box.height / 2 + (BOTTOM - 450) * scale,
    )
  await page.getByLabel('Real distance').fill(String(RIGHT - LEFT))
  await button('Put it in the plan').click()
  await expect(page.locator('svg image')).toBeVisible()
  expect((await level()).underlay?.mmPerPixel).toBeCloseTo(10, 1)
})

test('trace the outline, then accept the partition that was found', async () => {
  // Zooming to the new picture must be over before its corners are looked up.
  await expect
    .poll(async () => (await onPicture(1200, 0))[0] - (await onPicture(0, 0))[0])
    .toBeGreaterThan(700)
  await button('Wall').click()
  for (const [x, y] of [
    [LEFT, TOP],
    [LEFT, BOTTOM],
    [RIGHT, BOTTOM],
    [RIGHT, TOP],
    [LEFT, TOP],
  ] as const)
    await clickPicture(x, y)
  await expect.poll(async () => Object.keys((await level()).rooms).length).toBe(1)

  await button('Detect walls').click()
  // The four walls that are drawn already are not suggested again.
  await expect(suggestions()).toHaveCount(1)
  await button('Accept').click()
  await expect(suggestions()).toHaveCount(0)
  await expect(page.locator('[data-kind=room]')).toHaveCount(2)
  const { walls, rooms, nodes } = await level()
  expect(Object.keys(walls)).toHaveLength(7)
  expect(Object.keys(nodes)).toHaveLength(6)
  expect(Object.values(rooms).map((room) => room.wallSides.length)).toEqual([4, 4])

  await button('Detect walls').click()
  await expect(page.getByText('Every line found in the picture is already drawn.')).toBeVisible()
})

test('add a door and a window, and check the rooms', async () => {
  await button('Door').click()
  await clickPicture(MIDDLE, 400)
  await button('Window').click()
  await clickPicture(LEFT, 400)
  const { openings, walls, nodes, rooms } = await level()
  const places = Object.values(openings).map(({ kind, wallId }) => {
    const wall = walls[wallId]
    const [a, b] = [nodes[wall?.from ?? ''], nodes[wall?.to ?? '']]
    expect(a?.x).toBe(b?.x)
    return [kind, Math.round((a?.x ?? 0) / 1000)]
  })
  expect(places).toEqual([
    ['door', 4],
    ['window', 0],
  ])

  await button('Select').click()
  await page.keyboard.press('Escape')
  const areas = await page.locator('svg').getByText(/m²/).allTextContents()
  const sizes = areas.map((text) => Number.parseFloat(text)).sort((a, b) => b - a)
  // In the picture, between the lines. Tracing snaps to the grid, so allow 5%.
  const real = [MIDDLE - LEFT, RIGHT - MIDDLE].map((w) => ((w - 14) * (BOTTOM - TOP - 14)) / 1e4)
  expect(sizes).toHaveLength(2)
  for (const [i, size] of sizes.entries())
    expect(Math.abs(size / (real[i] ?? 0) - 1)).toBeLessThan(0.05)

  const list = Object.values(rooms).map((room) =>
    Math.min(...room.wallSides.map(({ wallId }) => nodes[walls[wallId]?.from ?? '']?.x ?? 0)),
  )
  const left = list[0] === Math.min(...list) ? 1 : 2
  await page.getByLabel(`Name of Room ${left}`).fill('Living room')
  await page.getByLabel(`Name of Room ${3 - left}`).fill('Kitchen')
  await expect(page.locator('svg').getByText('Living room')).toBeVisible()
  expect(
    Object.values((await level()).rooms)
      .map(({ name }) => name)
      .sort(),
  ).toEqual(['Kitchen', 'Living room'])
})

test('furnish a room in the plan and in 3D', async () => {
  // New things go into the selected room.
  await clickPicture(LEFT + 60, BOTTOM - 60)
  await showFurnish(page)
  for (const name of ['Add sofa', 'Add table']) await button(name).click()
  await showFurnish(page, 'Lamps')
  for (const name of ['Add ceiling lamp', 'Add desk lamp']) await button(name).click()
  await expect(items()).toHaveCount(4)
  await show3d(page)
  await expect(page.locator('[data-marker][transform]')).toBeAttached()
  await showFurnish(page)
  await button('Add armchair').click()
  const { items: placed, rooms } = await level()
  const byType = (type: string) => {
    const found = Object.entries(placed).find(
      ([, { source }]) => source.kind === 'catalogue' && source.typeId === `catalogue.${type}`,
    )
    if (!found) throw new Error(`No ${type}`)
    return { id: found[0], ...found[1] }
  }
  expect(byType('desk-lamp').attachedTo).toMatchObject({ kind: 'item', itemId: byType('table').id })
  const { attachedTo } = byType('ceiling-lamp')
  expect(attachedTo?.kind === 'ceiling' && rooms[attachedTo.roomId]?.name).toBe('Living room')
  expect(byType('armchair').position.y).toBe(0)
  await showPlan(page)
  await expect(items()).toHaveCount(5)
})

test('build a kitchen in the other room', async () => {
  await showFurnish(page, 'Kitchen')
  await button('Design kitchen').click()
  const builder = region('Kitchen builder')
  await builder.getByLabel('Room', { exact: true }).selectOption('Kitchen')
  const walls = builder.getByLabel('First wall')
  const choices = await walls.locator('option').evaluateAll((all) => all.map((o) => o.textContent))
  const free: string[] = []
  const refused: (string | null)[] = []
  for (const label of choices) {
    await walls.selectOption({ label: label ?? '' })
    if (await button('Place kitchen').isEnabled()) free.push(label ?? '')
    else refused.push(await builder.getByRole('status').textContent())
  }
  expect(free).toHaveLength(3)
  // The one with the door.
  expect(refused).toEqual(['The kitchen would block a wall opening.'])
  await walls.selectOption({ label: free[0] ?? '' })
  await expect(builder.getByRole('alert')).toHaveCount(0)
  await button('Place kitchen').click()
  await expect(page.getByText(/^Group of \d+ items$/)).toBeVisible()
  const { items: placed } = await level()
  const kitchen = Object.values(placed).filter(
    ({ source }) => source.kind === 'catalogue' && source.typeId.startsWith('kitchen.'),
  )
  expect(kitchen.length).toBeGreaterThan(5)
  expect(new Set(kitchen.map(({ groupId }) => groupId)).size).toBe(1)
  // All of it is on the kitchen's side of the partition.
  for (const { position } of kitchen) expect(position.x).toBeGreaterThan((MIDDLE - 200) * 10)
})

/** Just inside the corner of an item in the plan. A lamp can hang over its middle. */
async function corner(id: string) {
  const box = await page.locator(`[data-kind=item][data-id="${id}"]`).boundingBox()
  if (!box) throw new Error(`${id} is not in the plan`)
  return [box.x + 8, box.y + 8] as const
}
async function idOf(type: string) {
  const found = Object.entries((await level()).items).find(
    ([, { source }]) => source.kind === 'catalogue' && source.typeId === `catalogue.${type}`,
  )
  if (!found) throw new Error(`No ${type}`)
  return found[0]
}

test('restyle the walls of a room and an item', async () => {
  await page.keyboard.press('Escape')
  const sofa = await idOf('sofa')
  await page.mouse.click(...(await corner(sofa)))
  await page.getByLabel('Finish', { exact: true }).selectOption({ label: 'Linen' })
  await page.getByLabel('Colour code').fill('#2255cc')
  await page.keyboard.press('Tab')

  await page.mouse.click(...(await onPicture(LEFT, 640)))
  const surface = page.getByLabel('Surface', { exact: true })
  for (const side of ['left', 'right']) {
    await surface.selectOption(side)
    if (await button('Apply to all walls in room').isVisible()) break
  }
  await page.getByLabel('Colour code').fill('#cc2211')
  await button('Apply to all walls in room').click()

  const { items: placed, rooms, walls } = await level()
  expect(Object.values(placed[sofa]?.parts ?? {})).toContainEqual({
    kind: 'replace',
    use: expect.objectContaining({ materialId: 'materials.linen', tint: '#2255cc' }),
  })
  const inside = Object.values(rooms).flatMap((room) =>
    room.wallSides.map(({ wallId, side }) => [room.name, walls[wallId]?.[side].base.tint] as const),
  )
  for (const [room, tint] of inside)
    if (room === 'Living room') expect(tint).toBe('#cc2211')
    else expect(tint).not.toBe('#cc2211')
})

test('use an own model and an own photo', async () => {
  await page.keyboard.press('Escape')
  await showFurnish(page, 'My models')
  const library = region('My models')
  const chooser = page.waitForEvent('filechooser')
  await library.getByRole('button', { name: 'Import .glb files' }).click()
  await (await chooser).setFiles('public/assets/catalogue/chair.glb')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Own chair')
  await dialog.getByText('Save model').click()
  const before = await items().count()
  await clickPicture(LEFT + 60, BOTTOM - 60)
  await library.getByText('Own chair', { exact: true }).click()
  await expect(items()).toHaveCount(before + 1)
  await expect(page.getByLabel('Part', { exact: true })).toBeVisible()

  await page.mouse.click(...(await corner(await idOf('table'))))
  await page.getByLabel('Upload texture').setInputFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: await page.getByLabel('Colour code').screenshot(),
  })
  const finish = page.getByLabel('Finish', { exact: true })
  await expect(finish.locator('option:checked')).toHaveText('photo.png')
  const { customMaterials } = await project()
  expect(customMaterials).toHaveLength(1)
})

test('group and align furniture', async () => {
  await page.keyboard.press('Escape')
  const [sofa, chair] = [await idOf('sofa'), await idOf('armchair')]
  await page.mouse.click(...(await corner(sofa)))
  await page.keyboard.down('Shift')
  await page.mouse.click(...(await corner(chair)))
  await page.keyboard.up('Shift')
  await button('Centre').click()
  await button('Group').click()
  const { items: placed } = await level()
  const [a, b] = [placed[sofa], placed[chair]]
  expect(a?.groupId).toBeTruthy()
  expect(a?.groupId).toBe(b?.groupId)
  expect(a?.position.x).toBeCloseTo(b?.position.x ?? 0, 0)
})

test('set north and the time of day', async () => {
  await page.keyboard.press('Escape')
  await show3d(page)
  await showScene(page, 'Light')
  const light = region('Light')
  await light.getByLabel('North', { exact: true }).press('End')
  await light.getByRole('combobox', { name: 'Season' }).selectOption('summer')
  const before = (await project()).sun
  await light.getByLabel('Time of day').press('Home')
  const { northAngle, sun } = await project()
  expect(northAngle).toBe(359)
  // The first light of the day is low and in the east.
  expect(sun.elevation).toBeLessThan(before.elevation)
  expect(sun.direction).toBeLessThan(90)
})

test('a reload keeps the flat', async () => {
  const before = await project()
  await page.reload()
  await expect(items().first()).toBeVisible()
  await expect(items()).toHaveCount(Object.keys(before.levels[0]?.items ?? {}).length)
  await expect(page.locator('[data-kind=room]')).toHaveCount(2)
  // A reload doesn't show "Saved", so change something and take it back.
  await button('Add rug').click()
  await project()
  await button('Undo').click()
  await expect.poll(project).toEqual(before)
})

test('the exported file gives the same flat on another computer', async ({ browser }, info) => {
  const before = await project()
  await showProjects(page)
  const download = page.waitForEvent('download')
  await region('Projects').getByRole('button', { name: 'Export', exact: true }).click()
  const path = info.outputPath('flat.flatspace')
  await (await download).saveAs(path)

  const context = await browser.newContext()
  const other = await context.newPage()
  other.on('pageerror', (error) => errors.push(String(error)))
  await other.goto('/')
  await showProjects(other)
  await other.getByLabel('Flatspace file').setInputFiles(path)
  await expect(other.locator('[data-kind=room]')).toHaveCount(2)
  await expect(other.locator('svg image')).toBeVisible()
  await showFurnish(other)
  // The model and the photo came along, not only their names.
  const files = (on: Page) =>
    on.evaluate(async () => {
      const database = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('flatspace')
        request.onsuccess = () => resolve(request.result)
      })
      const all = await new Promise<{ id: string; file: Blob }[]>((resolve) => {
        const request = database.transaction('assets').objectStore('assets').getAll()
        request.onsuccess = () => resolve(request.result)
      })
      database.close()
      return all.map(({ id, file }) => `${id} ${file.type} ${file.size}`).sort()
    })
  expect(await files(page)).toHaveLength(3)
  expect(await files(other)).toEqual(await files(page))
  // Nothing is changed by opening it: the first edit stores it again, and undo takes that back.
  await other.getByRole('button', { name: 'Add rug', exact: true }).click()
  await project(other)
  await other.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect.poll(async () => ({ ...(await project(other)), id: before.id })).toEqual(before)
  await context.close()
})

test('the exported picture shows the red room', async () => {
  await show3d(page)
  await expect(page.locator('[data-marker][transform]')).toBeAttached()
  await button('Go to a room').click()
  await page.getByRole('menuitem', { name: 'Living room' }).click()
  await expect(page.locator('[data-current-room]')).toHaveText('Living room')
  await showScene(page, 'Camera')
  const download = page.waitForEvent('download')
  await button('Save a picture').click()
  const data = (await readFile(await (await download).path())).toString('base64')
  const red = await page.evaluate(async (data) => {
    const blob = await (await fetch(`data:image/png;base64,${data}`)).blob()
    const bitmap = await createImageBitmap(blob)
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No 2D canvas')
    context.drawImage(bitmap, 0, 0)
    const { data: pixels } = context.getImageData(0, 0, bitmap.width, bitmap.height)
    let count = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const [r = 0, g = 0, b = 0] = pixels.subarray(i, i + 3)
      if (r > 40 && r > 2 * g && r > 2 * b) count++
    }
    return count / (pixels.length / 4)
  }, data)
  expect(red).toBeGreaterThan(0.1)
})
