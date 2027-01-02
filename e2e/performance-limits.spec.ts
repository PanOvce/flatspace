/**
 * Lasting limits on the work of the 3D view. They count, so a slow computer gives the same answer.
 * Times are measured by scripts/performance. Runs on its own development server to use `@/core`.
 */
import { expect, type Page, test } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'

test.describe.configure({ mode: 'default', timeout: 120_000 })
test.use({ viewport: { width: 360, height: 240 } })

type Core = typeof import('@/core')
type Projects = typeof import('../scripts/performance/projects')
type Counts = { draws: number; light: number; buffers: number; frames: number }
declare global {
  interface Window {
    counts: Counts
    canvases: WeakRef<HTMLCanvasElement>[]
  }
}

let server: ViteDevServer
let address = ''

test.beforeAll(async ({ browser }) => {
  server = await createServer({
    logLevel: 'error',
    cacheDir: 'node_modules/.vite-performance',
    server: { port: 0, hmr: false, watch: null },
  })
  await server.listen()
  address = server.resolvedUrls?.local[0] ?? ''
  // The first visit makes the server prepare packages, which can reload the page.
  const page = await browser.newPage()
  await page.goto(`${address}?sample=rectangle`)
  await page.getByRole('button', { name: 'Walk' }).click()
  await page.locator('canvas').waitFor({ timeout: 60_000 })
  await page.waitForTimeout(3000)
  await page.close()
})
test.afterAll(() => server?.close())

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.addInitScript(() => {
    window.counts = { draws: 0, light: 0, buffers: 0, frames: 0 }
    window.canvases = []
    const { counts, canvases } = window
    const count = (name: keyof WebGL2RenderingContext, key: keyof Counts, by = 1) => {
      const { prototype } = WebGL2RenderingContext
      const original = prototype[name] as (...args: unknown[]) => unknown
      Object.assign(prototype, {
        [name](this: WebGL2RenderingContext, ...args: unknown[]) {
          counts[key] += by
          return original.apply(this, args)
        },
      })
    }
    count('drawArrays', 'draws')
    count('drawElements', 'draws')
    // The calculated light is the only thing that is stored in 3D textures.
    count('texSubImage3D', 'light')
    count('texImage3D', 'light')
    count('createBuffer', 'buffers')
    count('deleteBuffer', 'buffers', -1)
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => {
      counts.frames++
      return frame(callback)
    }
    const { getContext } = HTMLCanvasElement.prototype
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: never[]) {
      if (args[0] === 'webgl2' && !canvases.some((ref) => ref.deref() === this)) {
        canvases.push(new WeakRef(this))
      }
      return (getContext as (...all: never[]) => never).apply(this, args)
    }
  })
  await page.goto(`${address}?sample=rectangle`)
  await expect(page.getByRole('application', { name: 'Floor plan' })).toBeVisible()
})

const counts = (page: Page) => page.evaluate(() => ({ ...window.counts }))

/** Waits until nothing was drawn for longer than a slow computer waits before refining. */
async function settled(page: Page) {
  let last = -1
  await expect
    .poll(
      async () => {
        const { draws } = await counts(page)
        const still = draws === last
        last = draws
        return still
      },
      { intervals: [800], timeout: 90_000 },
    )
    .toBe(true)
}

async function open(page: Page, name: 'mixed' | 'lamps') {
  await page.evaluate(async (key) => {
    const { projectStore, registries }: Core = await import('/src/core/index.ts' as string)
    const projects: Projects = await import('/scripts/performance/projects.ts' as string)
    projectStore.load(projects[key]([...registries.itemTypes.list()]))
  }, name)
}

async function show(page: Page, mode: 'plan' | 'walk') {
  await page.evaluate(async (wanted) => {
    const { editorStore }: Core = await import('/src/core/index.ts' as string)
    editorStore.setState({ mode: wanted })
  }, mode)
  if (mode === 'walk') {
    const { draws } = await counts(page)
    await expect.poll(async () => (await counts(page)).draws).toBeGreaterThan(draws)
  } else await expect(page.locator('canvas')).toHaveCount(0)
}

test('looking round 100 items takes few draw calls, and nothing happens at rest', async ({
  page,
}) => {
  await open(page, 'mixed')
  await show(page, 'walk')
  await settled(page)
  const moves = 20
  const draws = await page.evaluate(async (count) => {
    const { service }: Core = await import('/src/core/index.ts' as string)
    const before = window.counts.draws
    for (let i = 0; i < count; i++) {
      const position = { x: 2500, y: 1650, z: 2300 }
      service('viewer').setCameraPose({ position, yaw: i * 3, pitch: -12 })
      await new Promise(requestAnimationFrame)
    }
    return window.counts.draws - before
  }, moves)
  // 90 at low quality, which is chosen without a graphics card. It was 215 when every move also
  // drew a second picture and its shadows.
  expect(draws / moves).toBeLessThan(150)

  for (const mode of ['walk', 'plan'] as const) {
    if (mode === 'plan') await show(page, mode)
    await settled(page)
    const before = await counts(page)
    await page.waitForTimeout(1000)
    expect(await counts(page)).toEqual(before)
  }
})

test('light is only calculated again for what changes it', async ({ page }) => {
  await open(page, 'mixed')
  await show(page, 'walk')
  await settled(page)
  const edit = async (kind: 'paint' | 'furniture' | 'corner') => {
    const before = (await counts(page)).light
    await page.evaluate(async (what) => {
      const { projectStore }: Core = await import('/src/core/index.ts' as string)
      projectStore.edit('test', (level) => {
        const wall = Object.values(level.walls)[0]
        const item = Object.values(level.items).find(({ position }) => position.y === 0)
        const corner = Object.values(level.nodes)[1]
        if (what === 'paint' && wall) wall.right.base.tint = '#5b8a72'
        if (what === 'furniture' && item) item.position.x += 50
        if (what === 'corner' && corner) corner.x += 50
      })
    }, kind)
    await settled(page)
    return (await counts(page)).light - before
  }
  expect(await edit('paint')).toBe(0)
  expect(await edit('furniture')).toBe(0)
  expect(await edit('corner')).toBeGreaterThan(0)
})

test('closing the 3D view and changing projects leaves nothing behind', async ({ page }) => {
  for (let i = 0; i < 3; i++) {
    await show(page, 'walk')
    await show(page, 'plan')
  }
  const client = await page.context().newCDPSession(page)
  await expect
    .poll(async () => {
      await client.send('HeapProfiler.collectGarbage')
      return page.evaluate(() => window.canvases.filter((ref) => ref.deref()).length)
    })
    // The browser may still hold the last one.
    .toBeLessThanOrEqual(1)

  await show(page, 'walk')
  const visit = async () => {
    for (const name of ['mixed', 'lamps'] as const) {
      await open(page, name)
      await settled(page)
    }
    return (await counts(page)).buffers
  }
  const first = await visit()
  expect(await visit()).toBe(first)
})
