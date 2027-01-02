/** Viewing a flat with fingers, on the sizes of phones and tablets. An emulated screen, not a phone. */
import { type CDPSession, expect, type Page, test } from '@playwright/test'

test.describe.configure({ timeout: 120_000 })
test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
})

type Finger = { x: number; y: number }

/** Real touches, with everything the browser itself does on them. Each list is one moment. */
async function gesture(page: Page, moments: Finger[][], between?: () => Promise<void>) {
  const session: CDPSession = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: Finger[]) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: fingers.map((finger, id) => ({ ...finger, id })),
    })
  const [first = [], ...others] = moments
  // One finger after the other, as a hand does it.
  for (let count = 1; count <= first.length; count++)
    await send('touchStart', first.slice(0, count))
  for (const fingers of others) await send('touchMove', fingers)
  await between?.()
  // A finger that leaves while it moves is a flick, and browsers ignore a tap right after one.
  await page.waitForTimeout(150)
  await send('touchEnd', [])
  await session.detach()
}

const slide = (from: Finger, to: Finger, steps = 8): Finger[][] =>
  Array.from({ length: steps + 1 }, (_, i) => [
    { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps },
  ])

const spread = (middle: Finger, from: number, to: number, steps = 8): Finger[][] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const half = (from + ((to - from) * i) / steps) / 2
    return [
      { x: middle.x - half, y: middle.y },
      { x: middle.x + half, y: middle.y },
    ]
  })

const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })

/** Top left corner and width of the part of the plan that is shown, in millimetres. */
async function shown(page: Page) {
  const box = (await plan(page).getAttribute('viewBox')) ?? ''
  const [x = 0, y = 0, width = 0] = box.split(' ').map(Number)
  return { x, y, width }
}

async function camera(page: Page) {
  const transform = (await page.locator('[data-marker]').getAttribute('transform')) ?? ''
  const [x = 0, z = 0, turn = 0] = (transform.match(/-?[\d.]+/g) ?? []).map(Number)
  return { x, z, yaw: -turn }
}

async function open3d(page: Page, mode: 'Walk' | 'Fly', sample = 'furnished') {
  await page.goto(`/?sample=${sample}`)
  await page.getByRole('button', { name: '3D', exact: true }).tap()
  await page.getByRole('button', { name: mode, exact: true }).tap()
  await expect(page.locator('[data-marker][transform]')).toHaveCount(1)
}

/** The page must stay as it is: only the plan, the 3D view and the panels move. */
async function expectStill(page: Page) {
  const state = await page.evaluate(() => ({
    scroll: [scrollX, scrollY],
    zoom: visualViewport?.scale,
    wider: document.documentElement.scrollWidth - innerWidth,
    taller: document.documentElement.scrollHeight - innerHeight,
  }))
  expect(state).toEqual({ scroll: [0, 0], zoom: 1, wider: 0, taller: 0 })
}

test('fingers move and zoom the plan without editing it', async ({ page }) => {
  await page.goto('/?sample=furnished')
  const item = plan(page).locator('[data-kind=item]').first()
  await expect(item).toBeVisible()
  const before = await shown(page)
  const mmPerPixel = before.width / 390

  // Starts on a piece of furniture, and on a wall.
  for (const target of [item, plan(page).locator('[data-kind=wall]').first()]) {
    const was = await shown(page)
    const at = await target.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      return { x: left + width / 2, y: top + height / 2 }
    })
    await gesture(page, slide(at, { x: at.x + 60, y: at.y + 30 }))
    const now = await shown(page)
    expect(was.x - now.x).toBeCloseTo(60 * mmPerPixel, -1)
    expect(was.y - now.y).toBeCloseTo(30 * mmPerPixel, -1)
    await expect(undo(page)).toBeDisabled()
  }

  const middle = { x: 195, y: 330 }
  await gesture(page, spread(middle, 80, 200))
  expect((await shown(page)).width).toBeCloseTo(before.width * (80 / 200), -1)
  await gesture(page, spread(middle, 200, 80))
  expect((await shown(page)).width).toBeCloseTo(before.width, -1)
  await expect(undo(page)).toBeDisabled()
  await expectStill(page)
})

test('a tapped item can be dragged, and a tap elsewhere lets go of it', async ({ page }) => {
  await page.goto('/?sample=furnished')
  const item = plan(page).locator('[data-kind=item]').first()
  await item.tap()
  await expect(page.locator('[data-rotate]')).toBeVisible()
  const view = await shown(page)
  const box = await item.boundingBox()
  if (!box) throw new Error('The item is not on the screen')
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await gesture(page, slide(at, { x: at.x + 30, y: at.y + 20 }))
  await expect(undo(page)).toBeEnabled()
  expect(await shown(page)).toEqual(view)
  await page.touchscreen.tap(195, 490)
  await expect(page.locator('[data-rotate]')).toHaveCount(0)
})

test('a finger drags the corners of a tapped wall, also where it meets another wall', async ({
  page,
}) => {
  await page.goto('/?sample=rectangle')
  const walls = plan(page).locator('[data-kind=wall]')
  await expect(walls.first()).toBeVisible()
  for (let index = 0; index < (await walls.count()); index++) {
    await walls.nth(index).tap()
    const corners = page.locator('[data-corner]')
    await expect(corners).toHaveCount(2)
    for (const end of [0, 1]) {
      const box = await corners.nth(end).boundingBox()
      if (!box) throw new Error('The corner is not on the screen')
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      const view = await shown(page)
      await gesture(page, slide(at, { x: at.x + 25, y: at.y + 25 }))
      await expect(undo(page)).toBeEnabled()
      expect(await shown(page)).toEqual(view)
      await undo(page).tap()
      await expect(undo(page)).toBeDisabled()
      await walls.nth(index).tap()
    }
  }
})

test('the whole flat is shown after turning the phone, unless the view was moved', async ({
  page,
}) => {
  await page.goto('/?sample=two-rooms')
  const walls = plan(page).locator('[data-kind=wall]')
  await expect(walls.first()).toBeVisible()
  const width = async () =>
    Math.max(
      ...(await walls.evaluateAll((all) => all.map((wall) => wall.getBoundingClientRect().right))),
    )
  const bottom = async () =>
    Math.max(
      ...(await walls.evaluateAll((all) => all.map((wall) => wall.getBoundingClientRect().bottom))),
    )
  const upright = await shown(page)
  await page.setViewportSize({ width: 664, height: 390 })
  await expect.poll(bottom).toBeLessThan(330)
  await page.setViewportSize({ width: 390, height: 664 })
  await expect.poll(() => shown(page)).toEqual(upright)
  expect(await width()).toBeLessThan(390)

  await gesture(page, slide({ x: 200, y: 500 }, { x: 150, y: 400 }))
  const moved = await shown(page)
  await page.setViewportSize({ width: 664, height: 390 })
  await expect.poll(async () => (await shown(page)).width).toBeGreaterThan(moved.width)
  const { x, y } = await shown(page)
  expect({ x, y }).toEqual({ x: moved.x, y: moved.y })
})

test('an iPhone reports two fingers twice, and the plan zooms once', async ({ page }) => {
  await page.goto('/?sample=rectangle')
  await expect(plan(page).locator('[data-kind=wall]').first()).toBeVisible()
  const before = await shown(page)
  await gesture(page, spread({ x: 195, y: 330 }, 100, 200), () =>
    plan(page).evaluate((element) => {
      for (const [type, scale] of [
        ['gesturestart', 1],
        ['gesturechange', 2],
      ] as const) {
        const event = new Event(type, { bubbles: true, cancelable: true })
        element.dispatchEvent(Object.assign(event, { scale, clientX: 195, clientY: 330 }))
      }
    }),
  )
  expect((await shown(page)).width).toBeCloseTo(before.width / 2, -1)
})

test('walking, looking around and zooming with fingers', async ({ page }, info) => {
  await open3d(page, 'Walk')
  const start = await camera(page)
  await gesture(page, slide({ x: 320, y: 130 }, { x: 200, y: 130 }))
  await expect.poll(async () => Math.abs((await camera(page)).yaw - start.yaw)).toBeGreaterThan(10)

  const pad = page.getByRole('group', { name: 'Move' })
  const box = await pad.boundingBox()
  if (!box) throw new Error('No pad')
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const before = await camera(page)
  // Somewhere there is room to go, whatever the sample looks like.
  for (const [dx, dy] of [
    [0, -45],
    [45, 0],
    [0, 45],
    [-45, 0],
  ] as const) {
    await gesture(page, slide(middle, { x: middle.x + dx, y: middle.y + dy }, 2), () =>
      page.waitForTimeout(500),
    )
  }
  const moved = await camera(page)
  expect(moved).not.toEqual(before)
  expect(moved.yaw).toBe(before.yaw)
  // Nothing keeps moving after the finger has gone.
  await page.waitForTimeout(500)
  const rest = await camera(page)
  await page.waitForTimeout(500)
  expect(await camera(page)).toEqual(rest)

  const picture = () => page.locator('canvas').screenshot({ animations: 'disabled' })
  const wide = await picture()
  await gesture(page, spread({ x: 250, y: 180 }, 60, 200))
  await page.waitForTimeout(800)
  expect((await camera(page)).yaw).toBe(rest.yaw)
  expect(wide.equals(await picture())).toBe(false)
  await page.screenshot({ path: info.outputPath('zoomed.png') })
  await expect(undo(page)).toBeDisabled()
  await expectStill(page)
})

test('a finger on furniture turns the view, and moves the item only after a tap', async ({
  page,
}) => {
  await open3d(page, 'Walk')
  await page.waitForTimeout(1000)
  const before = await camera(page)
  // The start of this sample looks across a table that fills the middle of the picture.
  const at = { x: 210, y: 380 }
  await gesture(page, slide(at, { x: 130, y: 380 }))
  await expect.poll(async () => Math.abs((await camera(page)).yaw - before.yaw)).toBeGreaterThan(5)
  await expect(undo(page)).toBeDisabled()
  await gesture(page, slide({ x: 130, y: 380 }, at))
  await expect.poll(async () => (await camera(page)).yaw).toBeCloseTo(before.yaw, 0)

  await page.touchscreen.tap(at.x, at.y)
  await expect(page.locator('[data-selection]')).toHaveText('Selected: box')
  const turned = (await camera(page)).yaw
  await gesture(page, slide(at, { x: 170, y: 400 }))
  await expect(undo(page)).toBeEnabled()
  expect((await camera(page)).yaw).toBe(turned)
})

test('a finger on furniture leaves it alone while something else is selected', async ({ page }) => {
  await page.goto('/?sample=furnished')
  // Something in the other room.
  const bed = plan(page).locator('[data-kind=item]').first()
  await bed.tap()
  await page.getByRole('button', { name: '3D', exact: true }).tap()
  await expect(page.locator('[data-marker][transform]')).toHaveCount(1)
  await page.waitForTimeout(1000)
  const before = await camera(page)
  await gesture(page, slide({ x: 210, y: 380 }, { x: 130, y: 380 }))
  await expect.poll(async () => Math.abs((await camera(page)).yaw - before.yaw)).toBeGreaterThan(5)
  await expect(undo(page)).toBeDisabled()
})

test('flying has buttons for the height, and a mouse hides the controls', async ({ page }) => {
  await open3d(page, 'Fly', 'two-rooms')
  for (const name of ['Higher', 'Lower']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
  }
  await page.getByRole('button', { name: 'Walk', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Higher' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Move' })).toBeVisible()
  await page.mouse.click(300, 150)
  await expect(page.getByRole('group', { name: 'Move' })).toHaveCount(0)
})

for (const [device, width, height] of [
  ['small phone', 320, 568],
  ['phone', 390, 664],
  ['phone on its side', 844, 340],
  ['small tablet', 768, 954],
  ['tablet', 820, 1106],
  ['tablet on its side', 1180, 746],
] as const) {
  test(`everything can be reached on a ${device}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    await page.goto('/?sample=furnished')
    await expect(plan(page).locator('[data-kind=wall]').first()).toBeVisible()
    await expectStill(page)
    await page.screenshot({ path: info.outputPath('plan.png') })

    const hide = page.getByRole('button', { name: 'Hide panel', exact: true })
    const show = page.getByRole('tab', { name: 'Build' })
    await show.tap()
    await expect(hide).toBeInViewport({ ratio: 1 })
    const rooms = page.getByRole('region', { name: 'Rooms' })
    await rooms.scrollIntoViewIfNeeded()
    await expect(rooms).toBeInViewport()
    // An iPhone zooms into the page for anything smaller.
    const sizes = await page
      .locator('input[type=text], input[type=number], select')
      .evaluateAll((all) => all.map((field) => Number.parseFloat(getComputedStyle(field).fontSize)))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16)
    await page.screenshot({ path: info.outputPath('panels.png') })
    await expectStill(page)
    await hide.tap()

    await page.getByRole('button', { name: '3D', exact: true }).tap()
    for (const mode of ['Walk', 'Fly']) {
      await page.getByRole('button', { name: mode, exact: true }).tap()
      await expect(page.locator('[data-marker][transform]')).toHaveCount(1)
      const pad = page.getByRole('group', { name: 'Move' })
      await expect(pad).toBeInViewport({ ratio: 1 })
      await page.getByRole('button', { name: 'Go to a room' }).tap({ trial: true })
      await show.tap({ trial: true })
      // No other control may lie on top of the pad or below it.
      const covered = await pad.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        return [0.1, 0.5, 0.9].flatMap((x) =>
          [0.1, 0.5, 0.9].filter((y) => {
            const hit = document.elementFromPoint(left + x * width, top + y * height)
            return hit && !element.contains(hit) && hit.tagName !== 'CANVAS'
          }),
        )
      })
      expect(covered).toEqual([])
    }
    await page.waitForTimeout(1000)
    await page.screenshot({ path: info.outputPath('fly.png') })
    await expectStill(page)
  })
}
