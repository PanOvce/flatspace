import { expect, type Page, test } from '@playwright/test'
import { showBuild } from './layout'

const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const all = (page: Page, kind: string) => plan(page).locator(`[data-kind=${kind}]`)
const details = (page: Page) => page.getByRole('complementary', { name: 'Selected' })
async function tool(page: Page, name: string) {
  await showBuild(page)
  await page.getByRole('button', { name, exact: true }).click()
}
const undo = (page: Page) => page.keyboard.press('ControlOrMeta+z')

/** Screen position of a plan point in millimetres. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  return plan(page).evaluate(
    (svg, point) => {
      const matrix = (svg as unknown as SVGSVGElement).getScreenCTM()
      if (!matrix) throw new Error('The plan is not visible')
      const pixel = new DOMPoint(point.x, point.y).matrixTransform(matrix)
      return [pixel.x, pixel.y] as [number, number]
    },
    { x, y },
  )
}
async function clickAt(page: Page, x: number, y: number, modifiers: ('Shift' | 'Alt')[] = []) {
  const [px, py] = await at(page, x, y)
  await page.mouse.move(px, py)
  for (const key of modifiers) await page.keyboard.down(key)
  await page.mouse.click(px, py)
  for (const key of modifiers) await page.keyboard.up(key)
}
async function drag(page: Page, from: [number, number], to: [number, number], release = true) {
  const a = await at(page, ...from)
  const b = await at(page, ...to)
  await page.mouse.move(...a)
  await page.mouse.down()
  await page.mouse.move(...b, { steps: 8 })
  if (release) await page.mouse.up()
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
})

test('typed lengths draw an exact room, and undo continues from the corner before', async ({
  page,
}) => {
  await page.goto('/')
  await tool(page, 'Wall')
  await clickAt(page, 1000, 1000)
  for (const [x, y, length] of [
    [1100, 3000, '300'],
    [3000, 4050, '412,5'],
    [5100, 2000, '300'],
  ] as const) {
    const [px, py] = await at(page, x, y)
    await page.mouse.move(px, py)
    await page.keyboard.type(length)
    await expect(plan(page).getByText(`${length}▏ cm inside`)).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(all(page, 'wall')).toHaveCount(3)
  await undo(page)
  await expect(all(page, 'wall')).toHaveCount(2)
  await page.mouse.move(...(await at(page, 5100, 2000)))
  await page.keyboard.type('300')
  await page.keyboard.press('Enter')
  await clickAt(page, 1000, 1000)
  await expect(all(page, 'wall')).toHaveCount(4)
  await expect(all(page, 'room')).toHaveCount(1)
  // What was typed is what the room measures inside.
  await expect(plan(page).getByText('412.5', { exact: true })).toHaveCount(2)
  await expect(plan(page).getByText('300', { exact: true })).toHaveCount(2)
})

test('Escape ends the chain, then leaves the tool', async ({ page }) => {
  await page.goto('/')
  await tool(page, 'Wall')
  await clickAt(page, 1000, 1000)
  await clickAt(page, 1000, 3000)
  await page.keyboard.press('Escape')
  await clickAt(page, 3000, 3000)
  await expect(all(page, 'wall')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'true')
})

test('dragging a wall resizes the room in one step, and Escape cancels', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  const width = (text: string) => plan(page).getByText(text, { exact: true })
  await expect(width('388')).toHaveCount(2)
  await drag(page, [4000, 1500], [5000, 1600])
  await expect(width('488')).toHaveCount(2)
  await expect(width('288')).toHaveCount(3) // Both sides of the room, and the selected wall.
  await undo(page)
  await expect(width('388')).toHaveCount(2)
  await drag(page, [4000, 1500], [5000, 1600], false)
  await expect(width('488')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(width('388')).toHaveCount(2)
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('pieces in one straight line move as one wall', async ({ page }) => {
  await page.goto('/?sample=two-rooms')
  await drag(page, [7000, 4500], [7500, 4500])
  // Both the bedroom and the living room became half a metre wider.
  await expect(plan(page).getByText('329', { exact: true }).first()).toBeVisible()
  await expect(plan(page).getByText('720', { exact: true })).toHaveCount(1)
  await undo(page)
  await expect(plan(page).getByText('670', { exact: true })).toHaveCount(1)
})

test('a corner can be dragged', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  const room = all(page, 'room')
  const before = await room.getAttribute('d')
  await drag(page, [4000, 3000], [4600, 3500])
  await expect(room).not.toHaveAttribute('d', before ?? '')
  await undo(page)
  await expect(room).toHaveAttribute('d', before ?? '')
})

test('doors go on walls only, never overlap, and can change wall and swing', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await tool(page, 'Door')
  await clickAt(page, 2000, 1500)
  await expect(all(page, 'opening')).toHaveCount(0)
  await clickAt(page, 1000, 2950)
  await expect(all(page, 'opening')).toHaveCount(1)
  // At the same place again: the second door goes beside the first.
  await clickAt(page, 1000, 2950)
  await expect(all(page, 'opening')).toHaveCount(2)
  const [a, b] = await all(page, 'opening')
    .locator('rect[fill-opacity]')
    .evaluateAll((rects) => rects.map((rect) => Number(rect.getAttribute('x'))))
  expect(Math.abs((a ?? 0) - (b ?? 0))).toBeGreaterThanOrEqual(799)
  await undo(page)

  await page.keyboard.press('Escape')
  await drag(page, [1000, 3000], [3990, 1500])
  const door = all(page, 'opening')
  await expect(door).toHaveCount(1)
  await expect(page.getByLabel('To top corner')).toBeVisible()
  const swing = door.locator('[data-swing]')
  const before = await swing.getAttribute('data-swing')
  await page.getByRole('button', { name: 'Swap hinges' }).click()
  await expect(swing).not.toHaveAttribute('data-swing', before ?? '')
  await page.getByLabel('Width', { exact: true }).fill('92,5')
  await page.getByLabel('To top corner').fill('30')
  await page.getByLabel('To bottom corner').focus()
  await expect(page.getByLabel('To bottom corner')).toHaveValue('165.5')
  // More than the wall is long: as far as it goes.
  await page.getByLabel('Width', { exact: true }).fill('900')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('288')
})

test('the panel changes a wall, and the chosen end moves', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await clickAt(page, 2000, 3000)
  const length = page.getByLabel('Between wall centres')
  await expect(length).toHaveValue('400')
  await page.getByLabel('Left', { exact: true }).check()
  await page.getByLabel('Inside, Room').fill('400,5')
  await page.keyboard.press('Enter')
  await expect(length).toHaveValue('412.5')
  await expect(plan(page).getByText('288', { exact: true })).toHaveCount(2)
  await length.fill('nonsense')
  await expect(length).toHaveAttribute('aria-invalid', 'true')
  await page.keyboard.press('Enter')
  await expect(length).toHaveValue('412.5')
  // A value that is still being typed is saved by clicking elsewhere.
  await details(page).getByLabel('Thickness').fill('20')
  await clickAt(page, 2000, 1000)
  await expect(plan(page).getByText('284', { exact: true })).toHaveCount(2)
  await page.getByLabel('Name', { exact: true }).fill('Studio')
  await expect(plan(page).getByText('Studio')).toBeVisible()
  await page.keyboard.press('Escape')
})

test('default sizes apply to what has not been changed', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await showBuild(page)
  await page.getByLabel('Thickness').fill('20')
  await page.keyboard.press('Enter')
  await expect(plan(page).getByText('380', { exact: true })).toHaveCount(2)
  await page.getByLabel('Height', { exact: true }).fill('270')
  await page.keyboard.press('Enter')
  await clickAt(page, 2000, 1000)
  await expect(page.getByLabel('Ceiling height')).toHaveValue('270')
})

test('several things: shift-click, selection box, delete', async ({ page }) => {
  await page.goto('/?sample=furnished')
  const count = await all(page, 'item').count()
  await clickAt(page, 4500, 5300)
  await clickAt(page, 5200, 4200, ['Shift'])
  await page.keyboard.press('Delete')
  await expect(all(page, 'item')).toHaveCount(count - 2)
  await undo(page)
  await expect(all(page, 'item')).toHaveCount(count)
  await drag(page, [3800, 300], [6600, 2700])
  await page.keyboard.press('Delete')
  await expect(all(page, 'item')).toHaveCount(count - 2)
  await expect(all(page, 'wall')).toHaveCount(8)
})

test('items drag through placement and take along what stands on them', async ({ page }) => {
  await page.goto('/?sample=furnished')
  const places = () =>
    all(page, 'item').evaluateAll((items) =>
      Object.fromEntries(
        items.map((item) => [
          item.getAttribute('data-id'),
          (item.getAttribute('transform') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [],
        ]),
      ),
    )
  const before = await places()
  await drag(page, [1500, 3700], [2300, 4300])
  const after = await places()
  const moved = (id: string, axis: number) => (after[id]?.[axis] ?? 0) - (before[id]?.[axis] ?? 0)
  expect(moved('table', 0)).toBeGreaterThan(400)
  expect(moved('vase', 0)).toBeCloseTo(moved('table', 0), 1)
  expect(moved('vase', 1)).toBeCloseTo(moved('table', 1), 1)
  expect(moved('sofa', 0)).toBe(0)
  await undo(page)
  expect(await places()).toEqual(before)
})

test('columns, half-height walls and the tape', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await tool(page, 'Column')
  await clickAt(page, 240, 240)
  // Flush in the corner: half a wall and half a column.
  await expect(all(page, 'column')).toHaveAttribute('transform', /^translate\(210 210\)/)
  await page.getByLabel('Depth').fill('50')
  await page.keyboard.press('Enter')
  await expect(all(page, 'column').locator('rect')).toHaveAttribute('height', '500')

  await tool(page, 'Half-height')
  await clickAt(page, 2000, 2000)
  await clickAt(page, 3000, 2000)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await clickAt(page, 2500, 2000)
  await expect(details(page).getByLabel('Height', { exact: true })).toHaveValue('110')

  await tool(page, 'Measure')
  await clickAt(page, 1000, 100)
  await clickAt(page, 1020, 2900)
  await expect(plan(page).getByText('288 cm')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(plan(page).getByText('288 cm')).toHaveCount(0)
})

test('zoom, pan and zoom to fit', async ({ page }) => {
  await page.goto('/?sample=two-rooms')
  const view = async () => (await plan(page).getAttribute('viewBox'))?.split(' ').map(Number) ?? []
  const start = await view()
  const wall = await at(page, 3500, 1500)
  await page.mouse.move(...wall)
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => (await view())[2]).toBeLessThan((start[2] ?? 0) * 0.8)
  // The point under the pointer stays.
  const [x, y] = await at(page, 3500, 1500)
  expect(Math.hypot(x - wall[0], y - wall[1])).toBeLessThan(1)
  const zoomed = await view()
  for (const button of ['right', 'middle'] as const) {
    const before = await view()
    await page.mouse.down({ button })
    await page.mouse.move(wall[0] + 80, wall[1] + 30)
    await page.mouse.up({ button })
    await page.mouse.move(...wall)
    expect((await view())[0]).toBeLessThan(before[0] ?? 0)
  }
  const before = await view()
  await page.keyboard.down(' ')
  await page.mouse.down()
  await page.mouse.move(wall[0] + 80, wall[1])
  await page.mouse.up()
  await page.keyboard.up(' ')
  expect((await view())[0]).toBeLessThan(before[0] ?? 0)
  expect((await view())[2]).toBeCloseTo(zoomed[2] ?? 0)
  await page.keyboard.press('0')
  await expect.poll(view).toEqual(start)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('shows the imported plan under the walls', async ({ page }) => {
  await page.goto('/')
  await tool(page, 'Wall')
  await clickAt(page, 1000, 1000)
  await clickAt(page, 1000, 3000)
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  // There is no import yet, so this writes what it will save straight into the database.
  await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(40, 30)
    canvas.getContext('2d')?.fillRect(0, 0, 40, 30)
    const file = await canvas.convertToBlob()
    const done = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const database = await done(indexedDB.open('flatspace'))
    const stores = database.transaction(['projects', 'assets'], 'readwrite')
    await done(stores.objectStore('assets').put({ id: 'plan', file }))
    const [project] = await done(stores.objectStore('projects').getAll())
    const offset = { x: 2000, y: 1000 }
    project.data.levels[0].underlay = { assetId: 'plan', mmPerPixel: 100, rotation: 90, offset }
    await done(stores.objectStore('projects').put(project))
    database.close()
  })
  await page.reload()
  const image = plan(page).locator('image')
  await expect(image).toHaveAttribute('width', '40')
  // A quarter turn counter-clockwise around its top left corner: it now reaches upwards.
  const box = await image.boundingBox()
  const [left, bottom] = await at(page, 2000, 1000)
  const [right, top] = await at(page, 5000, -3000)
  expect(box?.x).toBeCloseTo(left, 0)
  expect(box?.y).toBeCloseTo(top, 0)
  expect(box?.width).toBeCloseTo(right - left, 0)
  expect(box?.height).toBeCloseTo(bottom - top, 0)
})

for (const sample of ['two-rooms', 'furnished', 'awkward']) {
  test(`pictures of ${sample}`, async ({ page }, info) => {
    await page.goto(`/?sample=${sample}`)
    await expect(all(page, 'wall').first()).toBeVisible()
    await page.screenshot({ path: info.outputPath('plan.png') })
    await all(page, 'opening').first().click({ force: true })
    await page.screenshot({ path: info.outputPath('opening.png') })
  })
}
