/** What people see before they have drawn anything. */
import { expect, type Page, test } from '@playwright/test'
import { show3d, showPlan } from './layout'

const card = (page: Page) => page.getByRole('region', { name: 'How do you want to start?' })
const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.goto('/')
})

test('a template fills the open project and can be undone', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Two-room flat' }).click()
  await expect(card(page)).toHaveCount(0)
  await expect(plan(page).locator('[data-kind=room]')).toHaveCount(3)
  await expect(plan(page).locator('[data-swing]')).toHaveCount(3)
  await expect(button(page, 'Add box')).toBeVisible()
  await expect(button(page, 'Projects, open: Two-room flat')).toBeVisible()
  await button(page, 'Undo').click()
  await expect(card(page)).toBeVisible()
})

test('draw, trace or close', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Start with an empty flat' }).click()
  await expect(card(page)).toHaveCount(0)
  await expect(button(page, 'Wall')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Select').click()
  await card(page).getByRole('button', { name: 'Trace a floor plan' }).click()
  await expect(page.getByRole('dialog', { name: 'Import a floor plan' })).toBeVisible()
  await page.keyboard.press('Escape')
  await card(page).getByRole('button', { name: 'Close' }).click()
  await expect(card(page)).toHaveCount(0)
})

test('an empty 3D view says what to do', async ({ page }) => {
  await show3d(page)
  const empty = page.getByRole('region', { name: 'Nothing to see in 3D yet' })
  await empty.getByRole('button', { name: 'Studio' }).click()
  await expect(empty).toHaveCount(0)
  await expect(plan(page).locator('[data-kind=room]')).toHaveCount(2)
  await show3d(page)
  await expect(page.locator('[data-current-room]')).toHaveText(/^Room/)
  await showPlan(page)
})

test('furniture can be dropped where the start card was', async ({ page }) => {
  await page.getByRole('tab', { name: 'Furnish' }).click()
  // Not `dragTo`, which waits for the card to go before it starts.
  await button(page, 'Add box').hover()
  await page.mouse.down()
  await page.mouse.move(400, 400, { steps: 5 })
  await expect(card(page)).toHaveCount(0)
  await page.mouse.move(640, 400, { steps: 5 })
  // The browser accepts a drop only after the plan has shown where the item goes.
  const item = plan(page).locator('[data-kind=item]')
  await expect(item).toHaveCount(1)
  await page.mouse.move(641, 400)
  await page.waitForTimeout(200)
  await page.mouse.up()
  await expect(button(page, 'Undo')).toBeEnabled()
  await expect(item).toHaveCount(1)
  await expect(card(page)).toHaveCount(0)
})
