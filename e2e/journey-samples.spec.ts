/** From furnishing to a file and back, on every sample flat. */

import { samples } from '@fixtures'
import { expect, type Page, test } from '@playwright/test'
import type { Item, Level, Point, Project } from '@/contracts'
import { show3d, showFurnish, showPlan, showProjects, showScene } from './layout'

test.describe.configure({ timeout: 120_000 })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

/** The only stored project, once everything is saved. */
async function project(page: Page): Promise<Project> {
  // Without a graphics card the first 3D pictures can hold up saving for seconds.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 30_000 })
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
    return rows.map(({ data }) => data)
  })
  expect(all).toHaveLength(1)
  return all[0] as Project
}
const level = async (page: Page) => (await project(page)).levels[0] as Level

/** Clicks a point of the plan, in millimetres. */
async function clickPlan(page: Page, { x, y }: Point) {
  const point = await page.getByRole('application', { name: 'Floor plan' }).evaluate(
    (svg, [x, y]) => {
      const matrix = (svg as unknown as SVGSVGElement).getScreenCTM()
      const at = new DOMPoint(x, y).matrixTransform(matrix ?? undefined)
      return [at.x, at.y] as const
    },
    [x, y] as const,
  )
  await page.mouse.click(...point)
}
/** A place on the item beside its middle, where a lamp can hang. */
function beside({ position, size, rotationY }: Item): Point {
  const angle = (rotationY * Math.PI) / 180
  const x = size.x * 0.4
  return { x: position.x + x * Math.cos(angle), y: position.z - x * Math.sin(angle) }
}
function newest(before: Level, after: Level): [string, Item] {
  const added = Object.entries(after.items).filter(([id]) => !before.items[id])
  expect(added).toHaveLength(1)
  return added[0] as [string, Item]
}

/** The first wall in any room that can take the kitchen without covering anything. */
async function placeKitchen(page: Page) {
  await showFurnish(page, 'Kitchen')
  await button(page, 'Design kitchen').click()
  const builder = region(page, 'Kitchen builder')
  const room = builder.getByLabel('Room', { exact: true })
  for (let r = 0; r < (await room.locator('option').count()); r++) {
    await room.selectOption({ index: r })
    const wall = builder.getByLabel('First wall')
    for (let w = 0; w < (await wall.locator('option').count()); w++) {
      await wall.selectOption({ index: w })
      if (await button(page, 'Place kitchen').isDisabled()) continue
      if (await builder.getByRole('alert').count()) continue
      await button(page, 'Place kitchen').click()
      return
    }
  }
  throw new Error('No wall for a kitchen')
}

for (const name of Object.keys(samples)) {
  test(`furnish ${name}, go back and forth, and move it to another computer`, async ({
    page,
    browser,
  }, info) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(String(error)))
    await page.goto(`/?sample=${name}`)
    await showProjects(page)
    await button(page, 'Save as my project').click()
    await expect(region(page, 'Projects').locator('li[aria-current]')).toHaveCount(1)
    await expect(button(page, 'Undo')).toBeDisabled()

    await placeKitchen(page)
    const withKitchen = await level(page)
    await page.keyboard.press('Escape')
    await showFurnish(page)
    await button(page, 'Add sofa').click()
    const [sofa] = newest(withKitchen, await level(page))
    await page.getByLabel('Colour code').fill('#2255cc')
    const withSofa = await level(page)
    expect(JSON.stringify(withSofa.items[sofa]?.parts)).toContain('#2255cc')
    await button(page, 'Add armchair').click()
    const withChair = await level(page)
    const [chair] = newest(withSofa, withChair)
    await showFurnish(page, 'Lamps')
    await button(page, 'Add ceiling lamp').click()
    const [lamp] = newest(withChair, await level(page))

    // A wall without doors or windows, clicked in the middle.
    const [wallId, wall] =
      Object.entries(withChair.walls).find(
        ([id]) => !Object.values(withChair.openings).some((opening) => opening.wallId === id),
      ) ?? []
    const [a, b] = [withChair.nodes[wall?.from ?? ''], withChair.nodes[wall?.to ?? '']]
    if (!wallId || !a || !b) throw new Error('No wall')
    await clickPlan(page, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    await page.getByLabel('Surface', { exact: true }).selectOption('left')
    await page.getByLabel('Finish', { exact: true }).selectOption({ label: 'Red brick' })
    expect((await level(page)).walls[wallId]?.left.base.materialId).toBe('materials.redBrick')

    // The turn handle of a selected sofa can cover what is behind it, so the sofa comes last.
    for (const [i, id] of [chair, sofa].entries()) {
      const item = withChair.items[id]
      if (!item) throw new Error(`No ${id}`)
      if (i) await page.keyboard.down('Shift')
      await clickPlan(page, beside(item))
    }
    await page.keyboard.up('Shift')
    await button(page, 'Group').click()
    await expect(page.getByText('Group of 2 items')).toBeVisible()

    await show3d(page)
    await showScene(page, 'Light')
    await region(page, 'Light').getByLabel('North', { exact: true }).press('End')
    const furnished = await project(page)
    expect(furnished.northAngle).toBe(359)
    // Drawing every step in 3D would be slow.
    await showPlan(page)
    const { items } = furnished.levels[0] as Level
    expect(items[sofa]?.groupId).toBe(items[chair]?.groupId)
    expect(items[lamp]?.attachedTo?.kind).toBe('ceiling')

    // All the way back to the sample, and forward again.
    let steps = 0
    while (await button(page, 'Undo').isEnabled()) {
      await button(page, 'Undo').click()
      steps++
    }
    const { id: _, ...sample } = samples[name as keyof typeof samples]()
    const { id, ...start } = await project(page)
    expect(start).toEqual(JSON.parse(JSON.stringify(sample)))
    for (let i = 0; i < steps; i++) await button(page, 'Redo').click()
    await expect(button(page, 'Redo')).toBeDisabled()
    await expect.poll(() => project(page)).toEqual(furnished)

    const download = page.waitForEvent('download')
    await showProjects(page)
    await region(page, 'Projects').getByRole('button', { name: 'Export', exact: true }).click()
    const path = info.outputPath('flat.flatspace')
    await (await download).saveAs(path)
    const context = await browser.newContext()
    const other = await context.newPage()
    other.on('pageerror', (error) => errors.push(String(error)))
    await other.goto('/')
    await showProjects(other)
    await other.getByLabel('Flatspace file').setInputFiles(path)
    await expect(other.locator('[data-kind=item]')).toHaveCount(Object.keys(items).length)
    // An edit that is taken back stores the project as this computer understood it.
    await showFurnish(other)
    await button(other, 'Add rug').click()
    await project(other)
    await button(other, 'Undo').click()
    await expect.poll(async () => ({ ...(await project(other)), id })).toEqual(furnished)
    await context.close()
    expect(errors).toEqual([])
  })
}

test('a kitchen can go on either side of a wall that stands in the room', async ({ page }) => {
  await page.goto('/?sample=awkward')
  await showFurnish(page, 'Kitchen')
  await button(page, 'Design kitchen').click()
  await page.getByLabel('Room', { exact: true }).selectOption('North')
  await page.getByLabel('Upper cabinets').uncheck()
  // Too short for appliances.
  for (const name of ['Worktop with sink', 'Worktop with hob', 'Built-in oven'])
    await page.getByRole('checkbox', { name }).uncheck()
  const wall = page.getByLabel('First wall')
  const sides = await wall
    .locator('option', { hasText: '130 cm' })
    .evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).index))
  expect(sides).toHaveLength(2)
  const preview = page
    .getByRole('img', { name: 'Kitchen footprint' })
    .locator('[data-piece]')
    .first()
  const places: (string | null)[] = []
  for (const index of sides) {
    await wall.selectOption({ index })
    expect(await wall.evaluate((select) => (select as HTMLSelectElement).selectedIndex)).toBe(index)
    places.push(await preview.getAttribute('transform'))
  }
  expect(places[0]).not.toBe(places[1])
})
