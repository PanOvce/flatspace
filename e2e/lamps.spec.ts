import { expect, test } from '@playwright/test'
import { show3d, showFurnish, showScene } from './layout'

test('switch catalogue lamps together and undo', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await showFurnish(page, 'Lamps')
  for (const name of ['Add ceiling lamp', 'Add desk lamp'])
    await page.getByRole('button', { name, exact: true }).click()
  await show3d(page)
  await showScene(page, 'Light')
  const off = page.getByText('All lamps off')
  const on = page.getByText('All lamps on')
  await expect(on).toBeDisabled()
  await off.click()
  await expect(off).toBeDisabled()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(on).toBeDisabled()
})
