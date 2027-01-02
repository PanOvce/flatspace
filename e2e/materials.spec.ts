import { expect, test } from '@playwright/test'
import { showFurnish } from './layout'

test('a project can reuse a colour and a photo on a box', async ({ page }) => {
  await page.goto('/')
  await showFurnish(page)
  await page.getByRole('button', { name: 'Add box' }).click()
  const finish = page.getByLabel('Finish', { exact: true })
  await finish.selectOption('materials.oak')
  await page.getByLabel('Colour code').fill('#af1245')
  await expect(finish).toHaveValue('materials.oak')
  await page.getByRole('button', { name: 'Add to palette' }).click()
  await page.getByText('Finish settings').click()
  await page.getByLabel('Repeat width (mm)').fill('500')
  await page.getByLabel('Upload texture').setInputFiles({
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: await page.getByLabel('Colour code').screenshot(),
  })
  await expect(finish.locator('option:checked')).toHaveText('sample.png')
  await page
    .getByRole('group', { name: 'Project palette' })
    .getByRole('button', { name: '#af1245' })
    .click()
  await expect(page.getByLabel('Colour code')).toHaveValue(/af1245/i)
  await finish.selectOption('materials.paint')
  await finish.selectOption({ label: 'sample.png' })
  await expect(finish.locator('option:checked')).toHaveText('sample.png')
})
