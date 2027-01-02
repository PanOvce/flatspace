import { expect, type Page, test } from '@playwright/test'
import { show3d, showScene } from './layout'

type Spot = { x: number; z: number }

/** Where the camera is, read from the mini-map. */
async function camera(page: Page) {
  const transform = (await page.locator('[data-marker]').getAttribute('transform')) ?? ''
  const [x = 0, z = 0, turn = 0] = (transform.match(/-?[\d.]+/g) ?? []).map(Number)
  return { x, z, yaw: -turn }
}

/** Waits until slow frames have caught up, so that the mini-map shows where the camera is now. */
async function settled(page: Page) {
  let before = ''
  for (let same = 0; same < 4; ) {
    await page.waitForTimeout(100)
    const now = JSON.stringify(await camera(page))
    same = now === before ? same + 1 : 0
    before = now
  }
}

/** Looks at a point by dragging. Assumes the pitch that the room menu sets, -12 degrees. */
async function lookAt(page: Page, target: Spot, pitch = { from: -12, to: -12 }) {
  await settled(page)
  const { x, z, yaw } = await camera(page)
  const wanted = (Math.atan2(x - target.x, z - target.z) * 180) / Math.PI
  const turn = ((((wanted - yaw) % 360) + 540) % 360) - 180
  let [dx, dy] = [-turn / 0.17, (pitch.from - pitch.to) / 0.17]
  while (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
    const step = [dx, dy].map((d) => Math.max(-280, Math.min(280, d))) as [number, number]
    // Start above furniture so the gesture turns the camera instead of moving an item.
    const startY = step[1] < -120 ? 400 : 180
    await page.mouse.move(640, startY)
    await page.mouse.down()
    await page.mouse.move(640 + step[0], startY + step[1], { steps: 3 })
    await page.mouse.up()
    dx -= step[0]
    dy -= step[1]
  }
  await settled(page)
}

async function goTo(page: Page, room: string) {
  await page.getByRole('button', { name: 'Go to a room' }).click()
  await page.getByRole('menuitem', { name: room }).click()
  await expect(here(page)).toHaveText(room)
}

const here = (page: Page) => page.locator('[data-current-room]')
const selection = (page: Page) => page.locator('[data-selection]')

async function open3d(page: Page, sample: string, mode: 'Walk' | 'Fly' = 'Walk') {
  await page.goto(`/?sample=${sample}`)
  await show3d(page, mode)
  await expect(page.locator('[data-marker][transform]')).toHaveCount(1)
}

// Without a graphics card, a frame can take a tenth of a second.
test.describe.configure({ timeout: 120_000 })

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
})

test('walls, floors and ceilings are selected by clicking, but not by dragging', async ({
  page,
}, info) => {
  await open3d(page, 'two-rooms')
  await goTo(page, 'Living room')
  // The solid part of the wall between the rooms, seen from the living room.
  await lookAt(page, { x: 5800, z: 3000 })
  await expect(selection(page)).toHaveText('')
  await page.mouse.click(640, 400)
  await expect(selection(page)).toHaveText(/wall in Living room|floor of Living room/)
  await lookAt(page, { x: 5800, z: 3000 }, { from: -12, to: 2 })
  await page.mouse.click(640, 400)
  await expect(selection(page)).toHaveText(/wall in Living room/)
  await page.screenshot({ path: info.outputPath('wall.png') })
  await lookAt(page, { x: 5800, z: 3000 }, { from: 2, to: -60 })
  await page.mouse.click(640, 400)
  await expect(selection(page)).toHaveText('Selected: floor of Living room')
  await lookAt(page, { x: 5800, z: 3000 }, { from: -60, to: 60 })
  await page.mouse.click(640, 400)
  await expect(selection(page)).toHaveText('Selected: ceiling of Living room')
})

test('items and columns are selected by clicking', async ({ page }, info) => {
  await open3d(page, 'furnished')
  await goTo(page, 'Living room')
  await lookAt(page, { x: 2000, z: 3500 }, { from: -12, to: -20 })
  await page.mouse.click(640, 400)
  await expect(selection(page)).toHaveText('Selected: box')
  await page.screenshot({ path: info.outputPath('item.png') })

  await open3d(page, 'awkward')
  await goTo(page, 'North')
  await lookAt(page, { x: 3500, z: 1500 })
  await page.mouse.click(640, 400)
  await expect(selection(page)).toHaveText('Selected: column')
  await page.screenshot({ path: info.outputPath('column.png') })
})

test('the room menu leads into every room, and the keys work straight after', async ({
  page,
}, info) => {
  await open3d(page, 'awkward')
  for (const room of ['North', 'Hall', 'Core', 'East', 'Wedge']) {
    await goTo(page, room)
    await page.waitForTimeout(300)
    await page.screenshot({ path: info.outputPath(`${room}.png`) })
  }
  const before = await camera(page)
  await page.keyboard.press('ArrowLeft', { delay: 300 })
  await expect.poll(async () => (await camera(page)).yaw).toBeGreaterThan(before.yaw + 1)
})

test('flying changes the height and passes walls, and walking comes back inside', async ({
  page,
}, info) => {
  await open3d(page, 'two-rooms', 'Fly')
  await goTo(page, 'Bedroom')
  await lookAt(page, { x: 9000, z: 1000 }, { from: -12, to: 0 })
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect(here(page)).toHaveText('Outside the rooms', { timeout: 15_000 })
  await page.waitForTimeout(1500)
  await page.keyboard.up('w')
  await page.keyboard.down('e')
  await page.waitForTimeout(1500)
  await page.keyboard.up('e')
  await page.keyboard.up('Shift')
  await page.screenshot({ path: info.outputPath('outside.png') })
  await show3d(page)
  await expect(here(page)).toHaveText('Bedroom')
})

test('frames are drawn only when something changes', async ({ page }) => {
  await page.addInitScript(() => {
    const counter = { draws: 0 }
    Object.assign(window, { counter })
    for (const name of ['drawArrays', 'drawElements'] as const) {
      const original = WebGL2RenderingContext.prototype[name] as (...args: unknown[]) => void
      Object.assign(WebGL2RenderingContext.prototype, {
        [name](...args: unknown[]) {
          counter.draws++
          return original.apply(this, args)
        },
      })
    }
  })
  const draws = () =>
    page.evaluate(() => (window as unknown as { counter: { draws: number } }).counter.draws)
  await open3d(page, 'two-rooms')
  await expect.poll(draws).toBeGreaterThan(0)
  // Sharp textures arrive one by one and each needs a frame, which takes a while on slow machines.
  const drawnInASecond = async () => {
    const before = await draws()
    await page.waitForTimeout(1000)
    return (await draws()) - before
  }
  await expect.poll(drawnInASecond, { timeout: 20_000 }).toBe(0)
  const resting = await draws()
  await page.keyboard.press('ArrowLeft', { delay: 200 })
  await expect.poll(draws).toBeGreaterThan(resting)
})

test('eye height and speed can be changed', async ({ page }) => {
  await open3d(page, 'rectangle')
  await showScene(page, 'Camera')
  const eyes = page.getByLabel('Eye height')
  await eyes.focus()
  await page.keyboard.press('ArrowRight')
  await expect(eyes).toHaveAttribute('aria-valuetext', '166 cm')
  await page.getByLabel('Speed').fill('5000')
  await expect(page.getByLabel('Speed')).toHaveAttribute('aria-valuetext', '5.0 m/s')
})
