import { expect, type Page, test } from '@playwright/test'

const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const walls = (page: Page) => plan(page).locator('[data-kind=wall]')
const items = (page: Page) => plan(page).locator('[data-kind=item]')

/** Draws a closed room with four clicks and a fifth on the first corner. */
async function drawRoom(page: Page) {
  await page.getByRole('button', { name: 'Wall' }).click()
  for (const [x, y] of [
    [350, 200],
    [350, 600],
    [850, 600],
    [850, 200],
    [350, 200],
  ] as const) {
    await page.mouse.move(x, y)
    await page.mouse.click(x, y)
  }
}

/** Share of the 3D picture that is clearly red. */
async function redShare(page: Page) {
  const image = (await page.locator('canvas').screenshot()).toString('base64')
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${data}`)).blob(),
    )
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No 2D canvas')
    context.drawImage(bitmap, 0, 0)
    const { data: pixels } = context.getImageData(0, 0, bitmap.width, bitmap.height)
    let red = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const [r = 0, g = 0, b = 0] = pixels.slice(i, i + 3)
      if (r > 90 && g < r / 3 && b < r / 3) red++
    }
    return red / (pixels.length / 4)
  }, image)
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
})

test('draw a room, add and colour a box, see it in 3D, and find it after a reload', async ({
  page,
}) => {
  await page.goto('/')
  await drawRoom(page)
  await expect(walls(page)).toHaveCount(4)
  await expect(plan(page).getByText('Room 1')).toBeVisible()
  await expect(plan(page).getByText(/^\d+\.\d m²$/)).toBeVisible()

  await page.getByRole('button', { name: 'Add box' }).click()
  await expect(items(page)).toHaveCount(1)
  await page.getByLabel('Colour code').fill('#ff0000')
  await expect(items(page).locator('rect')).toHaveAttribute('fill', /#ff0000/i)

  await page.getByRole('button', { name: 'Walk' }).click()
  await expect.poll(() => redShare(page), { timeout: 20_000 }).toBeGreaterThan(0.005)

  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(walls(page)).toHaveCount(4)
  await expect(items(page).locator('rect')).toHaveAttribute('fill', /#ff0000/i)
  await page.getByRole('button', { name: 'Walk' }).click()
  await expect.poll(() => redShare(page), { timeout: 20_000 }).toBeGreaterThan(0.005)
})

test('undo takes back one step at a time, and a drag is one step', async ({ page }) => {
  await page.goto('/')
  await drawRoom(page)
  await page.getByRole('button', { name: 'Add box' }).click()
  await page.getByRole('button', { name: 'Select' }).click()
  const box = items(page)
  const before = await box.getAttribute('transform')
  const bounds = await box.boundingBox()
  if (!bounds) throw new Error('The box is not visible')
  await page.mouse.move(bounds.x + 20, bounds.y + 20)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 90, bounds.y + 60, { steps: 8 })
  await page.mouse.up()
  expect(await box.getAttribute('transform')).not.toBe(before)

  await page.keyboard.press('ControlOrMeta+z')
  await expect(box).toHaveAttribute('transform', before ?? '')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(box).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(walls(page)).toHaveCount(3)
  await expect(plan(page).locator('[data-kind=room]')).toHaveCount(0)
})

for (const sample of ['rectangle', 'two-rooms', 'furnished', 'awkward']) {
  test(`sample ${sample} opens in the plan and in 3D`, async ({ page }, info) => {
    await page.goto(`/?sample=${sample}`)
    await expect(walls(page).first()).toBeVisible()
    await page.screenshot({ path: info.outputPath('plan.png') })
    for (const mode of ['Walk', 'Fly']) {
      await page.getByRole('button', { name: mode }).click()
      await expect(page.locator('canvas')).toBeVisible()
      await page.waitForTimeout(700)
      await page.screenshot({ path: info.outputPath(`${mode}.png`) })
    }
  })
}
