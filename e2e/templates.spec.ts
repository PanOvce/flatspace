import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('start from a template, filter projects and save a 3D picture', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Projects' })
  await panel.getByText('Start from a template').click()
  await panel.getByRole('button', { name: 'Two-room flat', exact: true }).click()
  await expect(page.locator('[data-kind=room]')).toHaveCount(2)
  await panel.getByRole('button', { name: 'Studio', exact: true }).click()
  const search = panel.getByRole('searchbox')
  await search.fill('nothing matches')
  await expect(panel.getByText('No matching projects.')).toBeVisible()
  await search.clear()
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await expect(page.locator('[data-marker][transform]')).toBeAttached()
  const download = page.waitForEvent('download')
  await panel.getByText('Export 3D view as PNG').click()
  const bytes = await readFile(await (await download).path())
  expect(bytes.subarray(1, 4).toString()).toBe('PNG')
})
