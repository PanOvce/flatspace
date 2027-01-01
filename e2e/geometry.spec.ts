import { expect, type Page, test } from '@playwright/test'

/** Clicks with the wall tool from point to point. */
async function draw(page: Page, points: [x: number, y: number][]) {
  for (const [x, y] of points) {
    await page.mouse.move(x, y)
    await page.mouse.click(x, y)
  }
}

test('a wall drawn across a room splits it, and undo joins it again', async ({ page }, info) => {
  await page.goto('/')
  const plan = page.getByRole('application', { name: 'Floor plan' })
  const walls = plan.locator('[data-kind=wall]')
  const rooms = plan.locator('[data-kind=room]')
  await page.getByRole('button', { name: 'Wall' }).click()
  await draw(page, [
    [350, 200],
    [350, 600],
    [850, 600],
    [850, 200],
    [350, 200],
  ])
  await expect(rooms).toHaveCount(1)
  await page.getByLabel('Name of Room 1').fill('Studio')

  // From outside to outside, so it crosses two walls.
  await draw(page, [
    [500, 130],
    [650, 670],
  ])
  await page.keyboard.press('Escape')
  await expect(rooms).toHaveCount(2)
  await expect(walls).toHaveCount(9)
  await expect(plan.getByText('Studio')).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('split.png') })
  await page.getByRole('button', { name: 'Walk' }).click()
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForTimeout(700)
  await page.screenshot({ path: info.outputPath('walk.png') })

  await page.getByRole('button', { name: 'Plan' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rooms).toHaveCount(1)
  await expect(walls).toHaveCount(4)
})
