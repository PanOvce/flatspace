import { expect, test } from '@playwright/test'
import { showFurnish } from './layout'

test('preview, validate and undo a kitchen as one edit', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await showFurnish(page, 'Kitchen')
  await page.getByText('Design kitchen').click()
  const place = page.getByText('Place kitchen')
  const end = page.getByLabel('End (mm)', { exact: true })
  await end.fill('100')
  await expect(place).toBeDisabled()
  await end.fill('2500')
  await expect(place).toBeEnabled()
  await place.click()
  const items = page.locator('[data-kind=item]')
  expect(await items.count()).toBeGreaterThan(3)
  // Clicking inside a cabinet, not only on its lines, picks the kitchen.
  const cabinet = await items.first().boundingBox()
  if (!cabinet) throw new Error('No kitchen in the plan')
  await page.keyboard.press('Escape')
  await page.mouse.click(cabinet.x + cabinet.width * 0.3, cabinet.y + cabinet.height * 0.3)
  await expect(page.getByText(/^Group of \d+ items$/)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(items).toHaveCount(0)
  await page.getByText('Design kitchen').click()
  await page.getByLabel('L-shaped kitchen').check()
  await expect(place).toBeEnabled()
  await place.click()
  await expect(items.first()).toBeVisible()
})

test('a kitchen moves with its wall and says when it no longer fits', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await showFurnish(page, 'Kitchen')
  await page.getByText('Design kitchen').click()
  await page.getByText('Place kitchen').click()
  const items = page.locator('[data-kind=item]')
  await expect(items.first()).toBeVisible()
  await page.keyboard.press('Escape')
  /** Where the pieces are, in an order that doesn't depend on what is selected. */
  const places = () =>
    items.evaluateAll((all) =>
      all
        .map((el) => (el.getAttribute('transform')?.match(/-?[\d.]+/g) ?? []).map(Number))
        .map(([x = 0, y = 0]) => [Math.round(x), Math.round(y)] as const)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    )
  /** The kitchen fills the left wall, from the upper to the lower one. */
  const outline = async () => {
    const boxes = await items.evaluateAll((all) =>
      all.map((el) => el.getBoundingClientRect().toJSON()),
    )
    return {
      left: Math.min(...boxes.map((b) => b.left)),
      top: Math.min(...boxes.map((b) => b.top)),
      bottom: Math.max(...boxes.map((b) => b.bottom)),
    }
  }
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.click(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 6 })
    await page.mouse.up()
  }
  const before = await places()
  const { left, top, bottom } = await outline()
  await drag(left - 5, (top + bottom) / 2, 60, 0)
  await expect.poll(places).not.toEqual(before)
  const after = await places()
  const step = (after[0]?.[0] ?? 0) - (before[0]?.[0] ?? 0)
  expect(step).toBeGreaterThan(100)
  expect(after).toEqual(before.map(([x, y]) => [x + step, y]))
  await expect(page.getByText('no longer fits')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(places).toEqual(before)

  await drag(left + 250, bottom + 5, 0, -60)
  await expect(page.getByText('no longer fits')).toBeVisible()
  await page.mouse.click(left + 20, (top + bottom) / 2)
  await expect(page.getByText('stands in a wall')).toBeVisible()
})
