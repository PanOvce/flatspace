import { expect, test } from '@playwright/test'

test('group, drag one member, align with another box, undo and ungroup', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const plan = page.getByRole('application', { name: 'Floor plan' })
  // One item alone has nothing to align to.
  await expect(page.getByRole('region', { name: 'Group and align' })).toHaveCount(0)
  for (const [x, y] of [
    [350, 280],
    [520, 280],
    [680, 470],
  ] as const) {
    await button('Add box').dragTo(plan, { targetPosition: { x, y } })
  }
  const items = plan.locator('[data-kind=item]')
  await expect(items).toHaveCount(3)
  const a = items.nth(0),
    b = items.nth(1),
    c = items.nth(2)
  await a.click()
  await b.click({ modifiers: ['Shift'] })
  await page.keyboard.press('ControlOrMeta+g')
  await expect(page.getByText('Group of 2 items')).toBeVisible()
  await a.click()
  await button('Pick whole group').click()
  await a.click()
  const before = await b.getAttribute('transform')
  await a.dragTo(plan, { targetPosition: { x: 390, y: 360 } })
  await expect(b).not.toHaveAttribute('transform', before ?? '')
  await c.click({ modifiers: ['Shift'] })
  const old = await c.getAttribute('transform')
  await button('Left').click()
  await expect(c).not.toHaveAttribute('transform', old ?? '')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(c).toHaveAttribute('transform', old ?? '')
  await b.click()
  await page.keyboard.press('ControlOrMeta+Shift+g')
  await expect(button('Ungroup')).toHaveCount(0)
  await expect(button('Pick whole group')).toHaveCount(0)
})
