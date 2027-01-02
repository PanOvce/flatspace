import { expect, test } from '@playwright/test'

test('switch catalogue lamps together and undo', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  for (const name of ['Add ceiling lamp', 'Add desk lamp'])
    await page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  const off = page.getByText('All lamps off')
  const on = page.getByText('All lamps on')
  await expect(on).toBeDisabled()
  await off.click()
  await expect(off).toBeDisabled()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(on).toBeDisabled()
})
