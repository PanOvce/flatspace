import { expect, test } from '@playwright/test'

test('shortcuts respect the dialog, focused controls and the active drawing tool', async ({
  page,
}) => {
  await page.goto('/?sample=rectangle')
  const help = page.getByRole('button', { name: 'Keyboard shortcuts' })
  await help.click()
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('w')
  await page.keyboard.press('Escape')
  await expect(help).toBeFocused()
  const wall = page.getByRole('button', { name: 'Wall', exact: true })
  await expect(wall).toHaveAttribute('aria-pressed', 'false')
  await page.getByLabel('Jump to panel').focus()
  await page.keyboard.press('w')
  await expect(wall).toHaveAttribute('aria-pressed', 'false')
  await help.focus()
  await page.keyboard.press('w')
  await expect(wall).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.click(400, 350)
  await page.mouse.move(540, 350)
  await page.keyboard.press('2')
  await page.keyboard.press('0')
  await expect(
    page
      .getByRole('application')
      .getByText(/20.*cm/)
      .first(),
  ).toBeVisible()
})

for (const [width, height, sample] of [
  [360, 640, 'awkward'],
  [1280, 800, 'furnished'],
] as const) {
  test(`fitted ${sample} plan and panel navigation at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    await page.goto(`/?sample=${sample}`)
    const plan = page.getByRole('application', { name: 'Floor plan' })
    await expect(plan.locator('[data-kind=wall]').first()).toBeVisible()
    for (const name of ['Walk', 'Fly'])
      await page.getByRole('button', { name, exact: true }).click({ trial: true })
    await page.keyboard.press('0')
    await expect
      .poll(() =>
        plan.locator('[data-kind=wall]').evaluateAll((walls) =>
          walls.every((wall) => {
            const rect = wall.getBoundingClientRect()
            const narrow = 880 > innerWidth
            return (
              rect.top > (narrow ? 88 : 60) &&
              rect.bottom < innerHeight - 65 &&
              rect.left > (narrow ? 0 : 158) &&
              rect.right < innerWidth - (narrow ? 0 : 286)
            )
          }),
        ),
      )
      .toBe(true)
    await page.screenshot({ path: info.outputPath('plan.png') })
    if (width === 360) {
      await page.keyboard.press('m')
      await expect(page.getByRole('button', { name: 'Measure', exact: true })).toBeInViewport()
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Show panels' }).click()
    }
    await page.getByLabel('Jump to panel').selectOption({ label: 'Rooms' })
    await expect(page.getByRole('region', { name: 'Rooms' })).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Hide panels' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Hide panels' }).click()
    await expect(page.getByRole('button', { name: 'Show panels' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
}
