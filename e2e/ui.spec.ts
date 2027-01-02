import { expect, test } from '@playwright/test'
import { showBuild } from './layout'

test('shortcuts respect the dialog, focused controls and the active drawing tool', async ({
  page,
}) => {
  await page.goto('/?sample=rectangle')
  const help = page.getByRole('button', { name: 'Keyboard shortcuts' })
  await showBuild(page)
  await help.click()
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('w')
  await page.keyboard.press('Escape')
  await expect(help).toBeFocused()
  const wall = page.getByRole('button', { name: 'Wall', exact: true })
  await expect(wall).toHaveAttribute('aria-pressed', 'false')
  await page.getByLabel('Name of Room 1').focus()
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
    for (const name of ['Plan', '3D'])
      await page.getByRole('button', { name, exact: true }).click({ trial: true })
    await page.keyboard.press('0')
    await expect
      .poll(() =>
        plan.locator('[data-kind=wall]').evaluateAll((walls) =>
          walls.every((wall) => {
            const rect = wall.getBoundingClientRect()
            const narrow = 960 > innerWidth
            return (
              rect.top > (narrow ? 88 : 60) &&
              rect.bottom < innerHeight - 65 &&
              rect.left > (narrow ? 0 : 258) &&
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
    }
    await showBuild(page)
    const rooms = page.getByRole('region', { name: 'Rooms' })
    await rooms.scrollIntoViewIfNeeded()
    await expect(rooms).toBeInViewport()
    const hide = page.getByRole('button', { name: 'Hide panel', exact: true })
    await expect(hide).toBeInViewport({ ratio: 1 })
    await hide.click()
    await expect(rooms).toBeHidden()
  })
}

test('the right panel has only what belongs to the selection, and the plan stays where it is', async ({
  page,
}) => {
  await page.goto('/?sample=furnished')
  const plan = page.getByRole('application', { name: 'Floor plan' })
  const panel = page.getByRole('complementary', { name: 'Selected' })
  const items = plan.locator('[data-kind=item]')
  await expect(items.first()).toBeVisible()
  await expect(panel).toHaveCount(0)
  const place = async () => [await plan.getAttribute('viewBox'), await plan.boundingBox()]
  const before = await place()
  const sections = () =>
    panel.getByRole('region').evaluateAll((all) => all.map((one) => one.ariaLabel))

  await items.first().click()
  expect(await sections()).toEqual(['Properties', 'Turn', 'Colours and materials'])
  expect(await place()).toEqual(before)
  await items.nth(1).click({ modifiers: ['Shift'] })
  expect(await sections()).toEqual(['Group and align'])
  await page.getByRole('button', { name: 'Deselect' }).click()
  await expect(panel).toHaveCount(0)
  expect(await place()).toEqual(before)
})

test('the grid is there only while drawing', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  const grid = page.locator('#plan-grid')
  await expect(page.locator('[data-kind=wall]').first()).toBeVisible()
  await expect(grid).toHaveCount(0)
  await page.keyboard.press('w')
  await expect(grid).toHaveCount(1)
  await page.getByRole('tab', { name: 'Furnish' }).click()
  await expect(grid).toHaveCount(0)
})
