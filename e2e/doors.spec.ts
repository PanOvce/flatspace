/**
 * Runs on its own development server, like the lighting tests, so that it can put the camera right in
 * front of the door through `@/core`. Finding the way there with the keys fails on slow machines.
 */
import { expect, type Page, test } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'

test.describe.configure({ timeout: 120_000 })
test.use({ viewport: { width: 640, height: 400 } })

let server: ViteDevServer
let address = ''

test.beforeAll(async () => {
  server = await createServer({
    logLevel: 'error',
    cacheDir: 'node_modules/.vite-doors',
    server: { port: 0, hmr: false, watch: null },
  })
  await server.listen()
  address = server.resolvedUrls?.local[0] ?? ''
})
test.afterAll(() => server?.close())

type Core = typeof import('@/core')

const cameraZ = (page: Page) =>
  page.evaluate(async () => {
    const { service }: Core = await import('/src/core/index.ts' as string)
    return service('viewer').cameraPose()?.position.z ?? Number.NaN
  })

/** In the living room, one metre in front of the door `inner`, looking at it. */
const standAtDoor = (page: Page) =>
  page.evaluate(async () => {
    const { service }: Core = await import('/src/core/index.ts' as string)
    const position = { x: 4300, y: 1650, z: 4000 }
    service('viewer').setCameraPose({ position, yaw: 0, pitch: -12 })
  })

test('a closed door stops walking, and a click opens it', async ({ page }, info) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.goto(`${address}?sample=two-rooms`)
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await expect(page.locator('[data-marker][transform]')).toHaveCount(1, { timeout: 60_000 })
  const here = page.locator('[data-current-room]')

  await standAtDoor(page)
  await expect.poll(() => cameraZ(page)).toBe(4000)
  await page.keyboard.down('w')
  // It gets to the door, and then no further.
  await expect.poll(() => cameraZ(page), { timeout: 30_000 }).toBeLessThan(3400)
  await page.waitForTimeout(2000)
  await page.keyboard.up('w')
  // The wall's centre line is at z = 3000.
  expect(await cameraZ(page)).toBeGreaterThan(3200)
  await expect(here).toHaveText('Living room')
  await page.screenshot({ path: info.outputPath('closed.png') })

  await standAtDoor(page)
  await expect.poll(() => cameraZ(page)).toBe(4000)
  await page.mouse.click(320, 200)
  await expect(page.locator('[data-selection]')).toHaveText('Selected: door')
  await page.keyboard.down('w')
  await expect(here).toHaveText('Bedroom', { timeout: 30_000 })
  await page.keyboard.up('w')
  await page.screenshot({ path: info.outputPath('open.png') })
})
