import { readdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { show3d, showFurnish, showPlan } from './layout'

const items = (page: Page) =>
  page.getByRole('application', { name: 'Floor plan' }).locator('[data-kind=item]')
const list = (page: Page) => page.getByRole('region', { name: 'Items' })
const main = (page: Page) => page.getByRole('region', { name: 'Item', exact: true })
const properties = (page: Page) => page.getByRole('region', { name: 'Properties' })
const add = (page: Page, name: string) =>
  list(page)
    .getByRole('button', { name: `Add ${name}`, exact: true })
    .click()

/** Everything that went wrong in the page. */
function problemsOf(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  page.on('response', (response) => response.status() >= 400 && problems.push(response.url()))
  return problems
}

test('every type can be added and is shown in 3D without errors', async ({ page }, info) => {
  const problems = problemsOf(page)
  const models: string[] = []
  page.on('request', (request) => request.url().endsWith('.glb') && models.push(request.url()))
  await page.goto('/?sample=awkward')
  let added = 0
  for (const shelf of ['Furniture', 'Kitchen', 'Lamps', 'Decor'] as const) {
    await showFurnish(page, shelf)
    const buttons = list(page).getByRole('button')
    const count = await buttons.count()
    for (let i = 0; i < count; i++) {
      await buttons.nth(i).click()
      added++
      await expect(items(page)).toHaveCount(added)
    }
    for (const picture of await list(page).locator('img').all()) {
      await picture.scrollIntoViewIfNeeded()
      await expect
        .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBe(160)
    }
  }
  expect(added).toBeGreaterThanOrEqual(23)
  await page.screenshot({ path: info.outputPath('plan.png') })
  // Models are loaded only when they are shown.
  expect(models).toEqual([])
  await show3d(page, 'Fly')
  await expect(page.locator('canvas')).toBeVisible()
  const files = readdirSync('public/assets/catalogue').filter((name) => name.endsWith('.glb'))
  await expect.poll(() => new Set(models).size, { timeout: 20_000 }).toBe(files.length)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: info.outputPath('fly.png') })
  // Leaving and coming back uses what was disposed again.
  await showPlan(page)
  await show3d(page)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: info.outputPath('walk.png') })
  expect(problems).toEqual([])
})

test('a selected item can be changed, copied, undone and deleted', async ({ page }, info) => {
  const problems = problemsOf(page)
  await page.goto('/?sample=rectangle')
  await add(page, 'box')
  const panel = properties(page)
  await main(page).getByLabel('Name').fill('Fridge')
  const width = panel.getByLabel('Width')
  await width.fill('60,5')
  await width.press('Enter')
  await expect(items(page).locator('rect')).toHaveAttribute('width', '605')
  await expect(items(page).getByText('Fridge')).toBeVisible()

  // Leaving the field by selecting something else keeps the number.
  await panel.getByLabel('Depth').fill('50')
  await page.mouse.click(700, 770)
  await expect(items(page).locator('rect')).toHaveAttribute('height', '500')
  await items(page).click()

  const lock = main(page).getByRole('button', { name: 'Lock size and position' })
  await lock.click()
  await expect(width).toBeDisabled()
  await lock.click()
  await show3d(page, 'Fly')
  await page.waitForTimeout(1000)
  await page.screenshot({ path: info.outputPath('named-box.png') })
  await showPlan(page)

  await main(page).getByRole('button', { name: 'Duplicate' }).click()
  await expect(items(page)).toHaveCount(2)
  await main(page).getByRole('button', { name: 'Delete' }).click()
  await expect(items(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(items(page)).toHaveCount(2)
  expect(problems).toEqual([])
})

test('options, lights and colours change an item in 3D', async ({ page }, info) => {
  const problems = problemsOf(page)
  await page.goto('/?sample=rectangle')
  await add(page, 'shelf')
  await properties(page).getByLabel('Shelves').fill('7')
  await properties(page).getByLabel('Shelves').press('Enter')
  await properties(page).getByLabel('Back panel').uncheck()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(properties(page).getByLabel('Back panel')).toBeChecked()
  await expect(properties(page).getByLabel('Shelves')).toHaveValue('7')

  await show3d(page, 'Fly')
  await showFurnish(page, 'Lamps')
  await add(page, 'ceiling lamp')
  await page.waitForTimeout(1200)
  const picture = () => page.locator('canvas').screenshot()
  const lit = await picture()
  await main(page).getByLabel('Light on').uncheck()
  await expect.poll(async () => lit.equals(await picture())).toBe(false)

  await showFurnish(page)
  await add(page, 'armchair')
  await page.waitForTimeout(1200)
  const original = await picture()
  await page.getByLabel('Colour code').first().fill('#cc2222')
  await expect.poll(async () => original.equals(await picture())).toBe(false)
  await page.waitForTimeout(500)
  await page.screenshot({ path: info.outputPath('coloured.png') })
  expect(problems).toEqual([])
})
