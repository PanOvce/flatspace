import { expect, type Page, test } from '@playwright/test'

const item = (page: Page, id: string) =>
  page.getByRole('application', { name: 'Floor plan' }).locator(`[data-kind=item][data-id=${id}]`)

async function middle(page: Page, id: string) {
  const box = await item(page, id).boundingBox()
  if (!box) throw new Error(`${id} is not visible`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width }
}

/** Position in millimetres and rotation on the plan. */
async function pose(page: Page, id: string) {
  const transform = (await item(page, id).getAttribute('transform')) ?? ''
  return [...transform.matchAll(/-?\d+(\.\d+)?/g)].map(([value]) => Number(value))
}

test('furniture turns its back to a wall, and what stands on it comes along', async ({
  page,
}, info) => {
  await page.goto('/?sample=furnished')
  await page.getByRole('button', { name: 'Select' }).click()
  const vaseBefore = await pose(page, 'vase')
  const table = await middle(page, 'table')
  const scale = table.width / 1600
  // Grab the table beside the vase and take it to the wall on the left.
  const from = { x: table.x - 400 * scale, y: table.y + 200 * scale }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 1300 * scale, from.y, { steps: 12 })
  await page.mouse.up()
  await page.screenshot({ path: info.outputPath('table.png') })

  // The inner face is at x = 150 and the table is 900 deep.
  const [x, y, turn] = await pose(page, 'table')
  expect(x).toBeCloseTo(600, 0)
  expect(y).toBeCloseTo(3500, 0)
  expect(turn).toBe(-90)
  // It stood 300 to the right of the middle and 100 behind it.
  const vase = await pose(page, 'vase')
  expect(vase[0]).toBeCloseTo(500, 0)
  expect(vase[1]).toBeCloseTo(3200, 0)

  await page.getByRole('button', { name: 'Walk' }).click()
  await page.waitForTimeout(700)
  await page.screenshot({ path: info.outputPath('walk.png') })
  await page.getByRole('button', { name: 'Plan' }).click()

  await page.keyboard.press('ControlOrMeta+z')
  expect(await pose(page, 'vase')).toEqual(vaseBefore)
})

test('deleting a table keeps what stood on it', async ({ page }, info) => {
  await page.goto('/?sample=furnished')
  await page.getByRole('button', { name: 'Select' }).click()
  const table = await middle(page, 'table')
  await page.mouse.click(table.x - table.width / 4, table.y + 5)
  await page.keyboard.press('Delete')
  await expect(item(page, 'table')).toHaveCount(0)
  await expect(item(page, 'vase')).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('deleted.png') })
})
