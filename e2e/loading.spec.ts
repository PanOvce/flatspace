import { expect, test } from '@playwright/test'

test('the logo shows while the app loads, and goes away', async ({ page }, info) => {
  let arrive = () => {}
  const waiting = new Promise<void>((resolve) => {
    arrive = resolve
  })
  await page.route('**/*.js', async (route) => {
    await waiting
    await route.continue()
  })
  await page.goto('/?sample=rectangle', { waitUntil: 'commit' })
  const screen = page.locator('#loading')
  await expect(screen.getByRole('img', { name: 'Loading' })).toBeVisible()
  await expect(screen).toHaveCSS('opacity', '1')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeHidden()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: info.outputPath('loading.png') })
  arrive()
  await expect(page.getByRole('application')).toBeVisible()
  await expect(screen).toHaveCount(0)
})

test('a failed start says so and can be tried again', async ({ page }, info) => {
  await page.route('**/*.js', (route) => route.abort())
  await page.goto('/?sample=rectangle', { waitUntil: 'commit' })
  await expect(page.getByRole('alert')).toContainText('couldn’t start')
  await expect(page.locator('#loading')).toHaveCSS('opacity', '1')
  await page.screenshot({ path: info.outputPath('failed.png') })
  await page.unroute('**/*.js')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('application')).toBeVisible()
  await expect(page.locator('#loading')).toHaveCount(0)
})

test('the logo shows while the 3D view loads', async ({ page }, info) => {
  await page.goto('/?sample=rectangle')
  await expect(page.locator('#loading')).toHaveCount(0)
  let arrive = () => {}
  const waiting = new Promise<void>((resolve) => {
    arrive = resolve
  })
  await page.route('**/*.js', async (route) => {
    await waiting
    await route.continue()
  })
  await page.getByRole('button', { name: '3D', exact: true }).click()
  const logo = page.getByRole('img', { name: 'Loading' })
  await expect(logo).toBeVisible()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: info.outputPath('3d.png') })
  arrive()
  await expect(page.locator('canvas').first()).toBeVisible()
  await expect(logo).toHaveCount(0)
})
