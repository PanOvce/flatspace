import { expect, test } from '@playwright/test'
import { show3d, showScene, showSunDetails } from './layout'

test('four buttons and the time of day work at once', async ({ page }) => {
  await page.goto('/?sample=two-rooms')
  await show3d(page)
  await showScene(page, 'Light')
  const panel = page.getByRole('region', { name: 'Light' })
  const time = panel.getByLabel('Time of day')
  const names = ['Morning', 'Day', 'Evening', 'Night']
  const pressed = async () => {
    const all = names.map((name) => panel.getByRole('button', { name, exact: true }))
    const states = await Promise.all(all.map((button) => button.getAttribute('aria-pressed')))
    return names.filter((_, i) => states[i] === 'true').join()
  }
  // The sample's sun was set by hand.
  expect(await pressed()).toBe('')
  await expect(panel.getByLabel('Sun height')).toBeHidden()
  const before = await time.inputValue()
  for (const name of names) {
    await panel.getByRole('button', { name, exact: true }).click()
    await expect.poll(pressed).toBe(name)
  }
  await expect(time).toHaveAttribute('aria-valuetext', '23:00')
  // A second click on the same button isn't another step.
  await panel.getByRole('button', { name: 'Night', exact: true }).click()
  const undo = page.getByRole('button', { name: 'Undo' })
  for (const name of ['Evening', 'Day', 'Morning', '']) {
    await undo.click()
    await expect.poll(pressed).toBe(name)
  }
  await expect(time).toHaveValue(before)
  // Without choosing a season, over the whole day.
  await time.press('End')
  await expect(time).toHaveAttribute('aria-valuetext', '23:59')
  expect(await pressed()).toBe('')
  await time.press('Home')
  await expect(time).toHaveAttribute('aria-valuetext', '00:00')
  // A time of day stays one in another season.
  await panel.getByRole('button', { name: 'Evening', exact: true }).click()
  await showSunDetails(page)
  await panel.getByRole('combobox', { name: 'Season' }).selectOption('winter')
  await expect.poll(pressed).toBe('Evening')
})

test('north and solar time undo and reload with the chosen quality', async ({ page }) => {
  await page.goto('/')
  await show3d(page)
  await showSunDetails(page)
  const panel = page.getByRole('region', { name: 'Light' })
  const north = panel.getByLabel('North', { exact: true })
  const season = panel.getByRole('combobox', { name: 'Season' })
  const time = panel.getByLabel('Time of day')
  const standard = page.getByRole('button', { name: 'Standard' })
  const undo = page.getByRole('button', { name: 'Undo' })
  await expect(season).toHaveValue('')
  await north.press('End')
  await expect(north).toHaveValue('359')
  await undo.click()
  await expect(north).toHaveValue('0')
  await north.press('ArrowRight')
  // A season keeps the time that was shown for the sun set by hand.
  await expect(time).toHaveAttribute('aria-valuetext', '13:01')
  await season.selectOption('summer')
  await time.press('Home')
  await undo.click()
  await expect(time).toHaveAttribute('aria-valuetext', '13:01')
  await time.press('ArrowRight')
  await expect(time).toHaveAttribute('aria-valuetext', '13:02')
  const height = panel.getByLabel('Sun height')
  const before = await height.boundingBox()
  await height.press('Home')
  await expect(season).toHaveValue('')
  await expect(time).toBeEnabled()
  expect(await height.boundingBox()).toEqual(before)
  await undo.click()
  await expect(time).toHaveAttribute('aria-valuetext', '13:02')
  await showScene(page, 'Quality')
  await standard.click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await show3d(page)
  await expect(page.locator('canvas').first()).toBeVisible()
  await showSunDetails(page)
  await expect(north).toHaveValue('1')
  await expect(season).toHaveValue('summer')
  await expect(time).toHaveAttribute('aria-valuetext', '13:02')
  await showScene(page, 'Quality')
  await expect(standard).toHaveAttribute('aria-pressed', 'true')
})
