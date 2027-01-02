import { expect, test } from '@playwright/test'
import { showBuild } from './layout'

test('rooms can be renamed, and a whole name is one undo step', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await showBuild(page)
  const name = page.getByLabel('Name of Room 1')
  const plan = page.getByRole('application', { name: 'Floor plan' })
  await name.fill('')
  await name.pressSequentially('Kitchen')
  await expect(plan.getByText('Kitchen')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(name).toHaveValue('Room')
})
