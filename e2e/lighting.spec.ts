/**
 * Brightness of the real picture. Runs on its own development server, so that a test can change the
 * project through `@/core` instead of clicking through the interface of other packages.
 */
import { expect, type Page, test } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'
import { show3d, showScene, showSunDetails } from './layout'

test.describe.configure({ mode: 'default', timeout: 120_000 })
test.use({ viewport: { width: 360, height: 240 } })

let server: ViteDevServer
let address = ''

test.beforeAll(async ({ browser }) => {
  server = await createServer({
    logLevel: 'error',
    cacheDir: 'node_modules/.vite-lighting',
    server: { port: 0, hmr: false, watch: null },
  })
  await server.listen()
  address = server.resolvedUrls?.local[0] ?? ''
  // The first visit makes the server prepare packages, which can reload the page.
  const page = await browser.newPage()
  await page.goto(`${address}?sample=rectangle`)
  await show3d(page)
  await page.locator('canvas').waitFor({ timeout: 60_000 })
  await page.waitForTimeout(3000)
  await page.close()
})
test.afterAll(() => server?.close())

type Pose = [x: number, y: number, z: number, yaw: number, pitch: number]
type Core = typeof import('@/core')
type Edit = Parameters<Core['projectStore']['edit']>[1]

async function open(page: Page, sample: string, pose: Pose) {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.addInitScript(() => {
    const counter = window as unknown as { draws: number }
    counter.draws = 0
    const { prototype } = WebGL2RenderingContext
    for (const name of ['drawArrays', 'drawElements'] as const) {
      const original = prototype[name] as (...args: unknown[]) => void
      prototype[name] = function (this: unknown, ...args: unknown[]) {
        counter.draws++
        original.apply(this, args)
      }
    }
  })
  await page.goto(`${address}?sample=${sample}`)
  await show3d(page)
  await page.locator('canvas').waitFor()
  // Opening the view places the camera, which would undo a pose set before.
  await settled(page)
  await look(page, pose)
}

const look = async (page: Page, pose: Pose) => {
  await page.evaluate(async ([x, y, z, yaw, pitch]) => {
    const { service }: Core = await import('/src/core/index.ts' as string)
    service('viewer').setCameraPose({ position: { x, y, z }, yaw, pitch })
  }, pose)
  await settled(page)
}

const draws = (page: Page) => page.evaluate(() => (window as unknown as { draws: number }).draws)

/** Waits until nothing was drawn for longer than a slow computer waits before refining. */
async function settled(page: Page) {
  let last = -1
  await expect
    .poll(
      async () => {
        const now = await draws(page)
        const still = now === last && now > 0
        last = now
        return still
      },
      { intervals: [800], timeout: 90_000 },
    )
    .toBe(true)
}

/** `recipe` runs in the page, so it can't use anything from outside. */
async function edit(page: Page, recipe: Edit) {
  await page.evaluate(async (source) => {
    const { projectStore }: Core = await import('/src/core/index.ts' as string)
    projectStore.edit('test', new Function(`return (${source})`)())
  }, recipe.toString())
  await settled(page)
}

type Area = [x: number, y: number, width: number, height: number]
/** Average colour of a part of the picture, 0 to 255. The area is in parts of the picture. */
async function colour(
  page: Page,
  area: Area = [0, 0, 1, 1],
  from: 'capture' | 'screen' = 'capture',
) {
  const shot = from === 'screen' ? (await page.screenshot()).toString('base64') : ''
  return page.evaluate(
    async ([[x, y, w, h], data]) => {
      const { service }: Core = await import('/src/core/index.ts' as string)
      const blob = data
        ? await (await fetch(`data:image/png;base64,${data}`)).blob()
        : await service('viewer').capturePng()
      const bitmap = await createImageBitmap(blob)
      const size = [Math.round(w * bitmap.width), Math.round(h * bitmap.height)] as const
      const context = new OffscreenCanvas(...size).getContext('2d')
      if (!context) throw new Error('No 2D canvas')
      context.drawImage(bitmap, -Math.round(x * bitmap.width), -Math.round(y * bitmap.height))
      const { data: pixels } = context.getImageData(0, 0, ...size)
      const sum = [0, 0, 0]
      for (let i = 0; i < pixels.length; i++) {
        if (i % 4 < 3) sum[i % 4] = (sum[i % 4] ?? 0) + (pixels[i] ?? 0)
      }
      return sum.map((value) => value / (pixels.length / 4)) as [number, number, number]
    },
    [area, shot] as const,
  )
}
const light = (c: number[]) => c.reduce((a, b) => a + b) / 3

/** The middle of the long west wall of the living room, straight ahead. */
const WEST_WALL: Pose = [2500, 1500, 3000, 90, 0]
const MIDDLE: Area = [0.35, 0.35, 0.3, 0.3]

test('windows decide how bright a room is, and no room is black', async ({ page }) => {
  await open(page, 'two-rooms', WEST_WALL)
  const before = light(await colour(page, MIDDLE))
  await edit(page, (level) => {
    delete level.openings.south
  })
  const removed = light(await colour(page, MIDDLE))
  expect(removed).toBeLessThan(before - 20)
  expect(removed).toBeGreaterThan(90)
  await edit(page, (level) => {
    level.openings.west = {
      wallId: 'f-a',
      kind: 'window',
      offset: 700,
      width: 1800,
      height: 1500,
      sill: 800,
      parts: {},
    }
  })
  expect(light(await colour(page, MIDDLE))).toBeGreaterThan(removed + 15)
})

test('the sun makes a patch behind a window only', async ({ page }) => {
  // Straight down on the floor behind the south window, and the sunlit part of it.
  const PATCH: Area = [0.47, 0.3, 0.08, 0.2]
  await open(page, 'two-rooms', [2700, 2400, 5000, 0, -89])
  const sunny = light(await colour(page, PATCH))
  await edit(page, (_, project) => {
    project.sun.strength = 0
  })
  const cloudy = light(await colour(page, PATCH))
  expect(sunny).toBeGreaterThan(cloudy + 10)
  await edit(page, (level, project) => {
    project.sun.strength = 1
    level.openings = {}
  })
  const closed = await colour(page, PATCH)
  await edit(page, (_, project) => {
    project.sun.strength = 2
  })
  const stronger = await colour(page, PATCH)
  for (const i of [0, 1, 2] as const) expect(Math.abs(stronger[i] - closed[i])).toBeLessThan(0.6)
})

test('paint keeps its colour in daylight', async ({ page }) => {
  await open(page, 'two-rooms', WEST_WALL)
  const linear = (v: number) => (v <= 10.31 ? v / 3295 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  for (const paint of ['#5b8a72', '#a8472f', '#3f5f8f', '#d9c27a']) {
    await page.evaluate(async (tint) => {
      const { projectStore }: Core = await import('/src/core/index.ts' as string)
      projectStore.edit('test', (level) => {
        const wall = level.walls['a-b']
        if (wall) wall.left.base.tint = tint
      })
    }, paint)
    await settled(page)
    const wanted = [1, 3, 5].map((i) => linear(Number.parseInt(paint.slice(i, i + 2), 16)))
    const seen = (await colour(page, MIDDLE)).map(linear)
    const sum = (c: number[]) => c.reduce((a, b) => a + b)
    const brightness = sum(seen) / sum(wanted)
    expect(brightness).toBeGreaterThan(0.7)
    expect(brightness).toBeLessThan(1.25)
    // The mixture of red, green and blue, which is what makes it that colour.
    for (let i = 0; i < 3; i++) {
      const difference = (seen[i] ?? 0) / sum(seen) - (wanted[i] ?? 0) / sum(wanted)
      expect(Math.abs(difference)).toBeLessThan(0.05)
    }
  }
})

test('lamps light their room at night, unless switched off', async ({ page }) => {
  await open(page, 'two-rooms', WEST_WALL)
  await edit(page, (_, project) => {
    project.sun.elevation = -30
  })
  const night = light(await colour(page, MIDDLE))
  expect(night).toBeGreaterThan(40)
  const count = (lamps: number, on: boolean) =>
    page
      .evaluate(
        async ([lamps, on]) => {
          const { projectStore, registries }: Core = await import('/src/core/index.ts' as string)
          const box = registries.itemTypes.get('catalogue.placeholder')
          if (!box) throw new Error('No placeholder')
          if (!registries.itemTypes.get('test.lamp')) {
            registries.itemTypes.add({
              ...box,
              id: 'test.lamp',
              size: { x: 200, y: 200, z: 200 },
              light: { position: { x: 0, y: 100, z: 0 }, color: '#ffe2b8', lumens: 800 },
            })
          }
          projectStore.edit('test', (level) => {
            level.items = {}
            for (let i = 0; i < lamps; i++) {
              level.items[`lamp${i}`] = {
                source: { kind: 'catalogue', typeId: 'test.lamp' },
                position: { x: 1500 + (i % 2) * 500, y: 2300, z: 2000 + i * 400 },
                rotationY: 0,
                size: { x: 200, y: 200, z: 200 },
                parts: {},
                lightOn: on,
              }
            }
          })
        },
        [lamps, on] as const,
      )
      .then(() => settled(page))
  await count(1, true)
  const one = light(await colour(page, MIDDLE))
  expect(one).toBeGreaterThan(night + 25)
  // More than cast shadows: the others must still give light.
  await count(6, true)
  expect(light(await colour(page, MIDDLE))).toBeGreaterThan(one + 10)
  await count(6, false)
  expect(Math.abs(light(await colour(page, MIDDLE)) - night)).toBeLessThan(2)
  // The bedroom gets nothing from lamps behind its wall.
  await look(page, [5200, 1500, 1500, -90, 0])
  const bedroom = light(await colour(page, [0.05, 0.1, 0.15, 0.15]))
  await count(6, true)
  expect(Math.abs(light(await colour(page, [0.05, 0.1, 0.15, 0.15])) - bedroom)).toBeLessThan(2)
})

test('one click makes it day or night, and the view then rests', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 640 })
  await open(page, 'two-rooms', [2500, 1500, 3000, 180, 0])
  const WINDOW: Area = [0.45, 0.45, 0.1, 0.05]
  await showScene(page, 'Light')
  const seen: Record<string, { sky: number[]; all: number }> = {}
  for (const name of ['Morning', 'Day', 'Evening', 'Night']) {
    const before = await draws(page)
    await page.getByRole('button', { name, exact: true }).click()
    await settled(page)
    const after = await draws(page)
    expect(after).toBeGreaterThan(before)
    await page.waitForTimeout(1000)
    expect(await draws(page)).toBe(after)
    seen[name] = { sky: await colour(page, WINDOW), all: light(await colour(page)) }
  }
  const { Morning, Day, Evening, Night } = seen
  if (!Morning || !Day || !Evening || !Night) throw new Error('Not all were seen')
  expect(Day.all).toBeGreaterThan(Morning.all + 5)
  expect(Morning.all).toBeGreaterThan(Evening.all + 5)
  expect(Evening.all).toBeGreaterThan(Night.all + 20)
  // Dark, but never black.
  expect(Night.all).toBeGreaterThan(40)
  const warmth = ([r = 0, , b = 0]: number[]) => r - b
  expect(warmth(Evening.sky)).toBeGreaterThan(20)
  expect(warmth(Night.sky)).toBeLessThan(-20)
})

test('the picture refines, stops, and is the one that is captured', async ({ page }) => {
  await open(page, 'furnished', [800, 1650, 3000, -140, -15])
  const after = await draws(page)
  await page.waitForTimeout(1500)
  expect(await draws(page)).toBe(after)
  const area: Area = [0.3, 0.3, 0.3, 0.3]
  await page.addStyleTag({ content: '* { visibility: hidden } canvas { visibility: visible }' })
  const screen = await colour(page, area, 'screen')
  const captured = await colour(page, area)
  for (const i of [0, 1, 2] as const) expect(Math.abs(screen[i] - captured[i])).toBeLessThan(1.5)
})

test('a picture captured while moving on a slow computer has all its pixels', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  // Every frame seems to take longer than the limit, so movement is drawn simply.
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) =>
      original((time) => setTimeout(() => callback(time), 80))
  })
  await open(page, 'furnished', [800, 1650, 3000, -140, -15])
  const [moving, resting] = await page.evaluate(async () => {
    const { service }: Core = await import('/src/core/index.ts' as string)
    const viewer = service('viewer')
    /** Counts steps between neighbours that are larger than noise. Blurred edges have fewer. */
    const edges = async () => {
      const bitmap = await createImageBitmap(await viewer.capturePng())
      const { width, height } = bitmap
      const context = new OffscreenCanvas(width, height).getContext('2d')
      if (!context) throw new Error('No canvas')
      context.drawImage(bitmap, 0, 0)
      const { data } = context.getImageData(0, 0, width, height)
      let count = 0
      for (let i = 4; i < data.length; i += 4)
        if (Math.abs((data[i] ?? 0) - (data[i - 4] ?? 0)) > 30) count++
      return count
    }
    for (const yaw of [-141, -142, -143]) {
      viewer.setCameraPose({ position: { x: 800, y: 1650, z: 3000 }, yaw, pitch: -15 })
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    const first = await edges()
    await new Promise((resolve) => setTimeout(resolve, 4000))
    return [first, await edges()] as const
  })
  // The resting picture is averaged, which softens edges too, but less than missing pixels do.
  expect(moving).toBeGreaterThan(resting)
})

test('quality and sun can be changed in the panel, and a drag is one undo step', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 900 })
  await open(page, 'two-rooms', WEST_WALL)
  await showScene(page, 'Quality')
  await page.getByRole('button', { name: 'Low' }).click()
  await settled(page)
  const low = light(await colour(page, MIDDLE))
  await page.getByRole('button', { name: 'Standard' }).click()
  await settled(page)
  expect(Math.abs(light(await colour(page, MIDDLE)) - low)).toBeLessThan(6)

  await showSunDetails(page)
  const slider = page.getByLabel('Sun height')
  await slider.scrollIntoViewIfNeeded()
  const value = await slider.inputValue()
  const box = await slider.boundingBox()
  if (!box) throw new Error('No slider')
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 4 })
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  expect(Number(await slider.inputValue())).toBeGreaterThan(65)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(slider).toHaveValue(value)
})
