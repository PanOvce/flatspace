import { expect, test } from '@playwright/test'

test('F looks around with the mouse, and F again lets go of it', async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.goto('/?sample=two-rooms')
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  const marker = page.locator('[data-marker][transform]')
  await expect(marker).toHaveCount(1)
  // Browsers want a click in the page first.
  await page.mouse.click(700, 200)
  await page.keyboard.press('f')
  const message = page.getByText('Esc to release the mouse')
  await expect(message).toBeVisible()
  const before = await marker.getAttribute('transform')
  await page.mouse.move(760, 210, { steps: 4 })
  await expect(marker).not.toHaveAttribute('transform', before ?? '')
  await page.keyboard.press('f')
  await expect(message).toHaveCount(0)
})
