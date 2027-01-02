import { expect, test } from '@playwright/test'
import { material, showFurnish } from './layout'

test('a project can reuse a colour and a photo on a box', async ({ page }) => {
  await page.goto('/')
  await showFurnish(page)
  await page.getByRole('button', { name: 'Add box' }).click()
  const pressed = (name: string) =>
    expect(material(page, name)).toHaveAttribute('aria-pressed', 'true')
  await material(page, 'Oak').click()
  await page.getByLabel('Colour code').fill('#af1245')
  await pressed('Oak')
  await page.getByRole('button', { name: 'Add to palette' }).click()
  await page.getByText('Finish settings').click()
  await page.getByLabel('Repeat width (mm)').fill('500')
  await page.getByLabel('Upload texture').setInputFiles({
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: await page.getByLabel('Colour code').screenshot(),
  })
  await pressed('sample.png')
  await page
    .getByRole('group', { name: 'Project palette' })
    .getByRole('button', { name: '#af1245' })
    .click()
  await expect(page.getByLabel('Colour code')).toHaveValue(/af1245/i)
  await material(page, 'Paint').click()
  await material(page, 'sample.png').click()
  await pressed('sample.png')
})

test('walls are offered what suits them, and the rest after one click', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await page.locator('[data-kind=wall]').first().click()
  await expect(material(page, 'Red brick')).toBeVisible()
  await expect(material(page, 'Steel')).toHaveCount(0)
  await page.getByRole('button', { name: 'More materials' }).click()
  await material(page, 'Steel').click()
  await page.getByRole('button', { name: 'Fewer materials' }).click()
  await expect(material(page, 'Steel')).toHaveAttribute('aria-pressed', 'true')
  await expect(material(page, 'Loop carpet')).toHaveCount(0)
})

test('a texture can be uploaded with the keyboard', async ({ page }) => {
  await page.goto('/')
  await showFurnish(page)
  await page.getByRole('button', { name: 'Add box' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Upload texture' }).press('Enter')
  await chooser
})
