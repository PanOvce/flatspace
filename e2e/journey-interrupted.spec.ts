/** Work that stops in the middle: nothing half-finished is kept, and nothing finished is lost. */
import { expect, type Page, test } from '@playwright/test'
import type { Level, Point, Project } from '@/contracts'
import { showBuild, showFurnish, showProjects } from './layout'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const panel = (page: Page) => page.getByRole('region', { name: 'Projects', exact: true })
const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const kinds = (page: Page, kind: string) => plan(page).locator(`[data-kind=${kind}]`)

/** The stored projects by name, once everything is saved. */
async function stored(page: Page): Promise<Record<string, Project>> {
  await expect(page.getByText('Saving…', { exact: true })).toHaveCount(0)
  const all = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('flatspace')
      request.onsuccess = () => resolve(request.result)
    })
    const rows = await new Promise<{ data: unknown }[]>((resolve) => {
      const request = database.transaction('projects').objectStore('projects').getAll()
      request.onsuccess = () => resolve(request.result)
    })
    database.close()
    return rows.map(({ data }) => data as { name: string })
  })
  return Object.fromEntries(all.map((data) => [data.name, data as unknown as Project]))
}
const first = (project?: Project) => project?.levels[0] as Level

async function screen(page: Page, { x, y }: Point) {
  return plan(page).evaluate(
    (svg, [x, y]) => {
      const matrix = (svg as unknown as SVGSVGElement).getScreenCTM()
      const at = new DOMPoint(x, y).matrixTransform(matrix ?? undefined)
      return [at.x, at.y] as const
    },
    [x, y] as const,
  )
}
async function clickPlan(page: Page, point: Point) {
  const at = await screen(page, point)
  await page.mouse.move(...at)
  await page.mouse.click(...at)
}
async function template(page: Page, name: string) {
  const open = panel(page).getByRole('button', { name, exact: true })
  if (!(await panel(page).isVisible())) await showProjects(page)
  if (!(await open.isVisible())) await panel(page).getByText('Start from a template').click()
  await open.click()
  await expect(panel(page).locator('li[aria-current]')).toContainText(name)
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
})

test('a reload during a wall and during a drag keeps only finished steps', async ({ page }) => {
  await page.goto('/')
  await showBuild(page)
  await button(page, 'Wall').click()
  for (const [x, y] of [
    [1000, 1000],
    [1000, 5000],
    [6000, 5000],
  ] as const)
    await clickPlan(page, { x, y })
  await page.mouse.move(...(await screen(page, { x: 6000, y: 1000 })))
  await page.reload()
  await expect(kinds(page, 'wall')).toHaveCount(2)
  await showBuild(page)
  await expect(button(page, 'Wall')).toHaveAttribute('aria-pressed', 'false')

  // The outline can be finished from where it stopped.
  await button(page, 'Wall').click()
  for (const [x, y] of [
    [6000, 5000],
    [6000, 1000],
    [1000, 1000],
  ] as const)
    await clickPlan(page, { x, y })
  await expect(kinds(page, 'room')).toHaveCount(1)
  await showFurnish(page)
  await button(page, 'Add box').click()
  const box = kinds(page, 'item')
  const before = await box.getAttribute('transform')
  const bounds = await box.boundingBox()
  if (!bounds) throw new Error('No box')
  await page.mouse.move(bounds.x + 15, bounds.y + 15)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 90, bounds.y + 50, { steps: 4 })
  await expect(box).not.toHaveAttribute('transform', before ?? '')
  await page.reload()
  await expect(box).toHaveAttribute('transform', before ?? '')
  await expect(kinds(page, 'room')).toHaveCount(1)
})

test('another project is opened while a tool is half-finished', async ({ page }) => {
  await page.goto('/')
  await template(page, 'Empty rectangle')
  await template(page, 'Studio')
  const before = await stored(page)
  const corner = Object.values(first(before.Studio).nodes)[0] ?? { x: 0, y: 0 }
  await page.keyboard.press('Escape')
  await showBuild(page)
  await button(page, 'Wall').click()
  await clickPlan(page, { x: corner.x + 1500, y: corner.y + 1500 })

  await showProjects(page)
  const rectangle = panel(page).getByRole('button', { name: 'Empty rectangle' }).first()
  await rectangle.click()
  await expect(panel(page).locator('li[aria-current]')).toContainText('Empty rectangle')
  await expect(button(page, 'Select')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Undo')).toBeDisabled()
  await page.keyboard.press('Escape')
  // The first click starts a new wall instead of continuing the one from the other project.
  await button(page, 'Wall').click()
  await clickPlan(page, { x: corner.x + 2000, y: corner.y + 2000 })
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  expect(await stored(page)).toEqual(before)

  // An edit in one of them leaves the other alone, also right before switching.
  await showFurnish(page)
  await button(page, 'Add box').click()
  await showProjects(page)
  await panel(page).getByRole('button', { name: 'Studio' }).first().click()
  await expect(panel(page).locator('li[aria-current]')).toContainText('Studio')
  const furnished = Object.keys(first(before.Studio).items).length
  await expect(kinds(page, 'item')).toHaveCount(furnished)
  const after = await stored(page)
  expect(after.Studio).toEqual(before.Studio)
  expect(Object.keys(first(after['Empty rectangle']).items)).toHaveLength(1)
})

test('pending suggestions and moving the picture end with the project', async ({ page }) => {
  await page.goto('/')
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 600
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No 2D canvas')
    context.lineWidth = 12
    context.strokeRect(100, 100, 600, 400)
    return canvas.toDataURL().split(',')[1] ?? ''
  })
  await button(page, 'Import a picture or PDF').click()
  await page.getByLabel('File with the floor plan').setInputFiles({
    name: 'room.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  })
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  const stage = page.getByRole('application', { name: 'Set the scale' })
  await expect(stage).toBeVisible()
  const box = await stage.boundingBox()
  if (!box) throw new Error('No stage')
  for (const side of [-1, 1])
    await page.mouse.click(box.x + box.width / 2 + side * 200, box.y + box.height / 2)
  await page.getByLabel('Real distance').fill('400')
  await button(page, 'Put it in the plan').click()
  await expect(plan(page).locator('image')).toBeVisible()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  await showProjects(page)
  const options = (name: string) => panel(page).getByRole('button', { name: `Options for ${name}` })
  await options('Unnamed').click()
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  const rows = panel(page).getByRole('listitem')
  await expect(rows).toHaveCount(2)
  const openOther = async () => {
    await showProjects(page)
    const other = panel(page).locator('li:not([aria-current])')
    const name = (await other.locator('span.font-medium').textContent()) ?? ''
    await other.getByRole('button').first().click()
    await expect(panel(page).locator('li[aria-current] span.font-medium')).toHaveText(name)
  }

  await page.keyboard.press('Escape')
  await button(page, 'Detect walls').click()
  await expect(page.locator('[data-suggestion]')).toHaveCount(4)
  await openOther()
  await expect(page.locator('[data-suggestion]')).toHaveCount(0)
  await expect(button(page, 'Detect walls')).toBeVisible()

  await page.keyboard.press('Escape')
  await button(page, 'Move or turn').click()
  const move = page.getByRole('application', { name: 'Move the picture' })
  await expect(move).toBeVisible()
  await openOther()
  await expect(move).toHaveCount(0)
})

test('a damaged file changes nothing and the next one still opens', async ({ page }, info) => {
  await page.goto('/')
  await template(page, 'Two-room flat')
  await page.keyboard.press('Escape')
  await showFurnish(page)
  await button(page, 'Add sofa').click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const before = await stored(page)
  const items = Object.keys(first(before['Two-room flat']).items).length
  const download = page.waitForEvent('download')
  await showProjects(page)
  await panel(page).getByRole('button', { name: 'Export', exact: true }).click()
  const path = info.outputPath('flat.flatspace')
  await (await download).saveAs(path)
  const { readFile } = await import('node:fs/promises')
  const good = await readFile(path)
  const flipped = Buffer.from(good)
  for (let i = 60; i < 90; i++) flipped[i] = (flipped[i] ?? 0) ^ 0xff

  await page.keyboard.press('Escape')
  await showBuild(page)
  await button(page, 'Wall').click()
  await showProjects(page)
  const input = page.getByLabel('Flatspace file')
  for (const buffer of [good.subarray(0, good.length / 2), flipped]) {
    await input.setInputFiles({ name: 'flat.flatspace', mimeType: '', buffer })
    await expect(page.getByRole('alert')).toHaveText(
      'This file is damaged or incomplete. Nothing was imported.',
    )
  }
  expect(await stored(page)).toEqual(before)
  await expect(kinds(page, 'item')).toHaveCount(items)
  // Still in the middle of the same work.
  await expect(button(page, 'Wall')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Undo')).toBeEnabled()

  await input.setInputFiles({ name: 'flat.flatspace', mimeType: '', buffer: good })
  await expect(panel(page).getByRole('listitem')).toHaveCount(2)
  await expect(kinds(page, 'item')).toHaveCount(items)
  await expect(button(page, 'Undo')).toBeDisabled()
})

test('deleting a wall can be undone with everything that depended on it', async ({ page }) => {
  await page.goto('/')
  await template(page, 'Two-room flat')
  const name = 'Two-room flat'
  const level = async () => first((await stored(page))[name])
  const { walls, nodes, rooms, openings, items } = await level()
  const count = Object.keys(items).length + 2
  // The wall between the rooms is in both of them.
  const shared = Object.keys(walls).find(
    (id) =>
      Object.values(rooms).filter((room) => room.wallSides.some(({ wallId }) => wallId === id))
        .length === 2,
  )
  const wall = walls[shared ?? '']
  const [a, b] = [nodes[wall?.from ?? ''], nodes[wall?.to ?? '']]
  if (!shared || !a || !b) throw new Error('No wall between the rooms')
  const at = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  const taken = Object.values(openings).some(({ wallId }) => wallId === shared)
  await page.keyboard.press('Escape')
  await showBuild(page)
  if (!taken) {
    await button(page, 'Door').click()
    await clickPlan(page, at(0.5))
  }
  await button(page, 'Select').click()
  await page.keyboard.press('Escape')
  await showFurnish(page, 'Decor')
  await button(page, 'Add print “Red horizon”').click()
  await showFurnish(page, 'Lamps')
  await button(page, 'Add ceiling lamp').click()
  await expect(kinds(page, 'item')).toHaveCount(count)
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  const before = await level()

  await page.keyboard.press('Escape')
  await clickPlan(page, at(0.1))
  await page.keyboard.press('Delete')
  await expect(kinds(page, 'room')).toHaveCount(Object.keys(rooms).length - 1)
  const without = await level()
  expect(Object.values(without.openings).filter(({ wallId }) => wallId === shared)).toEqual([])
  expect(Object.keys(without.items)).toHaveLength(count)
  for (const item of Object.values(without.items))
    if (item.attachedTo?.kind === 'ceiling')
      expect(Object.keys(without.rooms)).toContain(item.attachedTo.roomId)
  await button(page, 'Undo').click()
  await expect.poll(level).toEqual(before)
  await button(page, 'Redo').click()
  await expect.poll(level).toEqual(without)
})
